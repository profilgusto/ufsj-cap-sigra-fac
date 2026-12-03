"use server";

import { randomInt } from "node:crypto";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db, tables } from "@/db";
import { cursoPorId, listarCursos } from "@/lib/cursos";
import { iguaisConstante } from "@/lib/comparar";
import { isUniqueViolation } from "@/lib/db-errors";
import {
  ERRO_LIMITE,
  excedeuLimite,
  ipCliente,
  registrarTentativa,
} from "@/lib/limite-acesso";
import { registrarEvento } from "@/lib/log";
import {
  enviarAvisoSolicitacaoCadastro,
  enviarCodigoCadastro,
  enviarConfirmacaoSolicitacaoCadastro,
} from "@/lib/mailer";

const CODIGO_VALIDADE_MIN = 15;
const REENVIO_COOLDOWN_S = 60;
const MAX_TENTATIVAS = 5;

/** Só emails institucionais podem pedir cadastro. */
const DOMINIOS_PERMITIDOS = ["ufsj.edu.br", "aluno.ufsj.edu.br"];

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("informe um email válido")
  .refine(
    (e) => DOMINIOS_PERMITIDOS.includes(e.slice(e.lastIndexOf("@") + 1)),
    "use um email institucional (@ufsj.edu.br ou @aluno.ufsj.edu.br)",
  );

export type CadastroResultado = { ok?: true; error?: string };

/** Envia o código de 6 dígitos para o email informado (um código ativo por email). */
export async function enviarCodigoSolicitacaoCadastro(
  emailBruto: string,
): Promise<CadastroResultado> {
  const parsed = emailSchema.safeParse(emailBruto);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const email = parsed.data;

  const ip = await ipCliente();
  if (await excedeuLimite("codigo_cadastro", email, ip)) {
    return { error: ERRO_LIMITE };
  }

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
    return { error: "Aguarde um minuto antes de pedir um novo código." };
  }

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
  await registrarTentativa("codigo_cadastro", email, ip);

  try {
    await enviarCodigoCadastro({ para: email, codigo });
  } catch (e) {
    console.error("falha ao enviar código de cadastro", e);
    return { error: "Não foi possível enviar o email. Tente novamente." };
  }
  return { ok: true };
}

/**
 * Confere o código SEM consumi-lo (o consumo acontece ao enviar os dados).
 * Retorna a linha válida ou a mensagem de erro.
 */
async function conferirCodigo(
  email: string,
  codigo: string,
): Promise<{ rowId: string } | { error: string }> {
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

  if (!row || row.expiraEm.getTime() < Date.now())
    return { error: "Código expirado. Peça um novo código." };
  if (row.tentativas >= MAX_TENTATIVAS)
    return { error: "Muitas tentativas. Peça um novo código." };
  if (!iguaisConstante(row.codigo, codigo)) {
    await db
      .update(tables.codigoVerificacao)
      .set({ tentativas: sql`${tables.codigoVerificacao.tentativas} + 1` })
      .where(eq(tables.codigoVerificacao.id, row.id));
    return { error: "Código incorreto." };
  }
  return { rowId: row.id };
}

/** Valida o código digitado; em caso de sucesso o formulário libera os dados cadastrais. */
export async function validarCodigoSolicitacaoCadastro(
  emailBruto: string,
  codigoBruto: string,
): Promise<CadastroResultado> {
  const parsed = emailSchema.safeParse(emailBruto);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const r = await conferirCodigo(parsed.data, String(codigoBruto).trim());
  return "error" in r ? { error: r.error } : { ok: true };
}

const dadosSchema = z
  .object({
    nome: z.string().trim().min(3, "nome muito curto"),
    tipo: z.enum(["sigra", "coordenacao", "colegiado"]),
    cursoId: z.string().uuid("selecione o curso").nullable(),
  })
  .refine((d) => d.tipo === "sigra" || d.cursoId, {
    message: "selecione o curso",
    path: ["cursoId"],
  });

/**
 * Registra o pedido de cadastro. O código é conferido de novo (o cliente não é
 * confiável) e consumido; depois os admins são avisados por email.
 */
export async function enviarSolicitacaoCadastro(entrada: {
  email: string;
  codigo: string;
  nome: string;
  tipo: "sigra" | "coordenacao" | "colegiado";
  cursoId: string | null;
}): Promise<CadastroResultado> {
  const emailParsed = emailSchema.safeParse(entrada.email);
  if (!emailParsed.success) return { error: emailParsed.error.issues[0].message };
  const email = emailParsed.data;

  const dados = dadosSchema.safeParse({
    nome: entrada.nome,
    tipo: entrada.tipo,
    cursoId: entrada.tipo === "sigra" ? null : entrada.cursoId || null,
  });
  if (!dados.success) return { error: dados.error.issues[0].message };

  const conferido = await conferirCodigo(email, String(entrada.codigo).trim());
  if ("error" in conferido) return { error: conferido.error };

  let curso = null;
  if (dados.data.cursoId) {
    curso = await cursoPorId(dados.data.cursoId);
    if (!curso || !curso.ativo) return { error: "curso inválido" };
  }

  const [existente] = await db
    .select({ id: tables.usuario.id })
    .from(tables.usuario)
    .where(eq(tables.usuario.email, email));
  if (existente) return { error: "Já existe uma conta com este email." };

  let nova;
  try {
    [nova] = await db
      .insert(tables.solicitacaoCadastro)
      .values({
        nome: dados.data.nome,
        email,
        papel: dados.data.tipo,
        cursoId: dados.data.cursoId,
      })
      .returning();
  } catch (e) {
    if (isUniqueViolation(e))
      return { error: "Já há uma solicitação pendente para este email." };
    throw e;
  }

  await db
    .update(tables.codigoVerificacao)
    .set({ usadoEm: new Date() })
    .where(eq(tables.codigoVerificacao.id, conferido.rowId));

  const tipoConta = !curso
    ? "SIGRA"
    : `${dados.data.tipo === "colegiado" ? "Colegiado" : "Coordenação"} — ${curso.nome}`;
  await registrarEvento({
    acao: "usuario.cadastro_solicitado",
    entidade: "usuario",
    entidadeId: nova.id,
    descricao: `Cadastro solicitado: ${nova.nome} (${nova.email}), ${tipoConta}`,
    ator: nova.nome,
    cursoId: nova.cursoId,
    dados: { nome: nova.nome, email: nova.email, cursoId: nova.cursoId },
  });

  // O pedido já está salvo: falha nos emails não pode derrubar a resposta.
  try {
    await enviarConfirmacaoSolicitacaoCadastro({
      para: nova.email,
      nome: nova.nome,
      tipoConta,
    });
  } catch (e) {
    console.error("falha ao enviar confirmação da solicitação de cadastro", e);
  }

  try {
    const admins = await db
      .select({ email: tables.usuario.email })
      .from(tables.usuario)
      .where(
        and(eq(tables.usuario.papel, "admin"), eq(tables.usuario.ativo, true)),
      );
    await enviarAvisoSolicitacaoCadastro({
      para: admins.map((a) => a.email),
      nome: nova.nome,
      email: nova.email,
      tipoConta,
      url: `${process.env.APP_URL ?? "http://localhost:3000"}/usuarios-fac`,
    });
  } catch (e) {
    console.error("falha ao avisar admins da solicitação de cadastro", e);
  }

  return { ok: true };
}

/** Cursos ativos para o seletor do formulário público. */
export async function listarCursosCadastro(): Promise<
  { id: string; nome: string }[]
> {
  return (await listarCursos()).map((c) => ({ id: c.id, nome: c.nome }));
}
