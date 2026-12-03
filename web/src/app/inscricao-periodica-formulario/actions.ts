"use server";

import { randomInt } from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db, tables } from "@/db";
import { conferirCodigoAtomico } from "@/lib/codigo-verificacao";
import { listarCursos, type Curso } from "@/lib/cursos";
import { buscarDiscentePorEmail } from "@/lib/discente";
import {
  ERRO_LIMITE,
  excedeuLimite,
  ipCliente,
  registrarTentativa,
} from "@/lib/limite-acesso";
import { enviarCodigoVerificacao } from "@/lib/mailer";
import { DOMINIO_ALUNO } from "@/lib/solicitacoes";
import { semestresAtivos } from "@/lib/semestre";
import { criarTokenInscricao } from "@/lib/token";

const CODIGO_VALIDADE_MIN = 15;
const REENVIO_COOLDOWN_S = 60;

// Só o domínio de discente: o formulário é o canal do aluno, e aceitar o
// domínio geral (@ufsj.edu.br) deixaria qualquer servidor/docente abrir
// solicitação informando nome e matrícula à mão.
const DOMINIOS_ACEITOS = [DOMINIO_ALUNO];

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("e-mail inválido")
  .refine(
    (e) => DOMINIOS_ACEITOS.some((d) => e.endsWith(d)),
    `use o seu e-mail institucional de discente (${DOMINIO_ALUNO})`,
  );

export type CursoAberto = { id: string; nome: string };

export type VerificacaoFormState =
  | {
      error?: string;
      fase?: "codigo" | "curso";
      email?: string;
      /** Código já validado, reapresentado na etapa de escolha do curso. */
      codigo?: string;
      /** Cursos com janela aberta (etapa de escolha manual). */
      cursos?: CursoAberto[];
    }
  | undefined;

/**
 * Cursos cuja janela de solicitações está aberta (semestre ativo com
 * `inscricoesAbertas`, programações vencidas já aplicadas).
 */
async function cursosComJanelaAberta(): Promise<Curso[]> {
  const ativos = await semestresAtivos();
  const abertos = new Set(
    ativos.filter((s) => s.inscricoesAbertas).map((s) => s.cursoId),
  );
  return (await listarCursos()).filter((c) => abertos.has(c.id));
}

export async function enviarCodigo(
  _prev: VerificacaoFormState,
  formData: FormData,
): Promise<VerificacaoFormState> {
  const parsed = emailSchema.safeParse(formData.get("email"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const email = parsed.data;

  if ((await cursosComJanelaAberta()).length === 0)
    return { error: "O período de solicitações não está aberto." };

  // Teto por e-mail e por IP: o destinatário é um terceiro (bomba de e-mails).
  const ip = await ipCliente();
  if (await excedeuLimite("codigo_inscricao", email, ip))
    return { fase: "codigo", email, error: ERRO_LIMITE };

  const [ultimo] = await db
    .select({ criadoEm: tables.codigoVerificacao.criadoEm })
    .from(tables.codigoVerificacao)
    .where(eq(tables.codigoVerificacao.email, email))
    .orderBy(desc(tables.codigoVerificacao.criadoEm))
    .limit(1);
  if (
    ultimo &&
    Date.now() - ultimo.criadoEm.getTime() < REENVIO_COOLDOWN_S * 1000
  ) {
    return {
      fase: "codigo",
      email,
      error: "Aguarde um minuto antes de pedir um novo código.",
    };
  }

  // Um código ativo por email: os anteriores deixam de valer.
  await db
    .update(tables.codigoVerificacao)
    .set({ usadoEm: new Date() })
    .where(
      and(
        eq(tables.codigoVerificacao.email, email),
        isNull(tables.codigoVerificacao.usadoEm),
      ),
    );

  const codigo = String(randomInt(100000, 1000000));
  await db.insert(tables.codigoVerificacao).values({
    email,
    codigo,
    expiraEm: new Date(Date.now() + CODIGO_VALIDADE_MIN * 60 * 1000),
  });

  await registrarTentativa("codigo_inscricao", email, ip);
  await enviarCodigoVerificacao({ para: email, codigo });
  return { fase: "codigo", email };
}

/**
 * Confere o código informado SEM consumi-lo (o consumo acontece só quando o
 * token de inscrição é emitido — a etapa de escolha de curso reapresenta o
 * mesmo código). Retorna a linha válida ou um estado de erro.
 */
async function conferirCodigo(
  email: string,
  codigo: string,
): Promise<
  | { ok: true; rowId: string }
  | { ok: false; estado: VerificacaoFormState }
> {
  const [row] = await db
    .select()
    .from(tables.codigoVerificacao)
    .where(
      and(
        eq(tables.codigoVerificacao.email, email),
        isNull(tables.codigoVerificacao.usadoEm),
      ),
    )
    .orderBy(desc(tables.codigoVerificacao.criadoEm))
    .limit(1);

  const invalido = { fase: "codigo" as const, email };
  if (!row || row.expiraEm.getTime() < Date.now())
    return {
      ok: false,
      estado: { ...invalido, error: "Código expirado. Peça um novo código." },
    };
  const conf = await conferirCodigoAtomico(row, email, codigo);
  if (!conf.ok) {
    const error =
      conf.motivo === "incorreto"
        ? "Código incorreto."
        : conf.motivo === "limite"
          ? ERRO_LIMITE
          : "Muitas tentativas. Peça um novo código.";
    return { ok: false, estado: { ...invalido, error } };
  }
  return { ok: true, rowId: row.id };
}

/** Consome o código, emite o token do curso e segue para o formulário. */
async function emitirTokenESeguir(
  rowId: string,
  email: string,
  cursoId: string,
): Promise<never> {
  await db
    .update(tables.codigoVerificacao)
    .set({ usadoEm: new Date() })
    .where(eq(tables.codigoVerificacao.id, rowId));
  const token = await criarTokenInscricao(email, cursoId);
  redirect(`/inscricao-periodica-formulario/${token}`);
}

/**
 * Verifica o código e detecta o curso do discente: (1) email no espelho de
 * alunos → curso do aluno, se a janela dele estiver aberta; (2) email fora do
 * espelho (ou ambíguo) → etapa de escolha entre os cursos com janela aberta
 * (pulada quando só há um).
 */
export async function verificarCodigo(
  _prev: VerificacaoFormState,
  formData: FormData,
): Promise<VerificacaoFormState> {
  const parsed = emailSchema.safeParse(formData.get("email"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const email = parsed.data;
  const codigo = String(formData.get("codigo") ?? "").trim();

  const abertos = await cursosComJanelaAberta();
  if (abertos.length === 0)
    return { error: "O período de solicitações não está aberto." };

  const conferido = await conferirCodigo(email, codigo);
  if (!conferido.ok) return conferido.estado;

  const discente = await buscarDiscentePorEmail(email);
  if (discente) {
    const cursoAberto = abertos.find((c) => c.id === discente.cursoId);
    if (!cursoAberto) {
      const cursos = await listarCursos();
      const nome =
        cursos.find((c) => c.id === discente.cursoId)?.nome ?? "seu curso";
      return {
        fase: "codigo",
        email,
        error: `O período de solicitações do seu curso (${nome}) não está aberto.`,
      };
    }
    return emitirTokenESeguir(conferido.rowId, email, cursoAberto.id);
  }

  // Discente fora do espelho: com um único curso aberto, segue direto; com
  // vários, pede a escolha manual (o código só é consumido na escolha).
  if (abertos.length === 1) {
    return emitirTokenESeguir(conferido.rowId, email, abertos[0].id);
  }
  return {
    fase: "curso",
    email,
    codigo,
    cursos: abertos.map((c) => ({ id: c.id, nome: c.nome })),
  };
}

/** Etapa manual: o discente fora do espelho escolhe o curso da solicitação. */
export async function escolherCurso(
  _prev: VerificacaoFormState,
  formData: FormData,
): Promise<VerificacaoFormState> {
  const parsed = emailSchema.safeParse(formData.get("email"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const email = parsed.data;
  const codigo = String(formData.get("codigo") ?? "").trim();
  const cursoId = String(formData.get("cursoId") ?? "");

  const abertos = await cursosComJanelaAberta();
  const curso = abertos.find((c) => c.id === cursoId);
  if (!curso)
    return {
      fase: "curso",
      email,
      codigo,
      cursos: abertos.map((c) => ({ id: c.id, nome: c.nome })),
      error: "Selecione um curso com o período de solicitações aberto.",
    };

  const conferido = await conferirCodigo(email, codigo);
  if (!conferido.ok) return conferido.estado;

  return emitirTokenESeguir(conferido.rowId, email, curso.id);
}
