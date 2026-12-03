"use server";

import { PutObjectCommand } from "@aws-sdk/client-s3";
import { revalidatePath } from "next/cache";
import { and, count, eq } from "drizzle-orm";
import { z } from "zod";
import { db, tables } from "@/db";
import type { TipoAnexo, TipoSolicitacao } from "@/db/schema";
import { escanearVirus } from "@/lib/antivirus";
import { detectarTipoArquivo, type TipoArquivo } from "@/lib/arquivo-magic";
import { isUniqueViolation } from "@/lib/db-errors";
import { buscarDiscentePorEmail } from "@/lib/discente";
import { abreComoPdf, verificarHistorico } from "@/lib/historico-pdf";
import { registrarEvento } from "@/lib/log";
import { cursoPorId } from "@/lib/cursos";
import { enviarConfirmacaoSolicitacao } from "@/lib/mailer";
import { s3, S3_BUCKET } from "@/lib/s3";
import { semestreAtivo } from "@/lib/semestre";
import {
  gerarProtocolo,
  MAX_ANEXO_BYTES,
  NEGATIVA_OPCIONAL,
  ROTULO_ANEXO,
  ROTULO_TIPO,
  rotulosOptativas,
  separarDisciplinas,
  TIPOS_ACEITOS_ANEXO,
} from "@/lib/solicitacoes";
import { verificarTokenInscricao } from "@/lib/token";

const TIPOS = [
  "quebra_pre_requisito",
  "extrapolacao_carga_horaria",
  "primeiro_periodo_vagas",
  "inconsistencia_historico",
  "optativa_outro_curso",
  "outro",
] as const satisfies readonly TipoSolicitacao[];

// Tipos que exigem a(s) disciplina(s) de matrícula / a disciplina a quebrar.
const PEDE_MATRICULA: TipoSolicitacao[] = [
  "quebra_pre_requisito",
  "inconsistencia_historico",
  "extrapolacao_carga_horaria",
  "primeiro_periodo_vagas",
];
const PEDE_QUEBRA: TipoSolicitacao[] = [
  "quebra_pre_requisito",
  "inconsistencia_historico",
];

/** Teto de solicitações por e-mail verificado e semestre (contra spam/abuso). */
const MAX_SOLICITACOES_POR_SEMESTRE = 10;

const optativaItemSchema = z.object({
  curso: z.string().trim().max(200),
  nome: z.string().trim().max(200),
  codigo: z.string().trim().max(50),
});

const solicitacaoSchema = z
  .object({
    nomeCompleto: z.string().trim().min(5, "informe o nome completo").max(200, "nome muito longo"),
    matricula: z.string().trim().min(3, "informe a matrícula").max(30, "matrícula inválida"),
    tipo: z.enum(TIPOS, { message: "selecione o tipo de solicitação" }),
    tipoOutro: z.string().trim().max(200, "descrição do tipo muito longa"),
    relato: z.string().trim().max(2000, "a justificativa deve ter até 2 mil caracteres"),
    disciplinasMatricula: z.string().trim().max(2000, "lista de disciplinas muito longa"),
    disciplinasMatriculaSelecao: z
      .string()
      .trim()
      .max(10_000)
      .transform((s, ctx) => {
        if (!s) return [];
        try {
          return z.string().array().parse(JSON.parse(s));
        } catch {
          ctx.addIssue({
            code: "custom",
            message: "dados inválidos das disciplinas de matrícula",
          });
          return z.NEVER;
        }
      }),
    disciplinasDesmatricula: z.string().trim().max(2000, "lista de disciplinas muito longa"),
    disciplinaQuebra: z.string().trim().max(500, "nome da disciplina muito longo"),
    optativas: z
      .string()
      .trim()
      .max(10_000)
      .transform((s, ctx) => {
        if (!s) return [];
        try {
          return optativaItemSchema.array().parse(JSON.parse(s));
        } catch {
          ctx.addIssue({
            code: "custom",
            message: "dados inválidos das disciplinas optativas",
          });
          return z.NEVER;
        }
      }),
    aceite: z.literal("on", {
      message: "é necessário aceitar a declaração para enviar",
    }),
  })
  .superRefine((d, ctx) => {
    if (PEDE_MATRICULA.includes(d.tipo) && d.disciplinasMatricula.length === 0)
      ctx.addIssue({
        code: "custom",
        message: "informe a(s) disciplina(s) na(s) qual(is) deseja se matricular",
      });
    if (PEDE_QUEBRA.includes(d.tipo) && d.disciplinaQuebra.length === 0)
      ctx.addIssue({
        code: "custom",
        message: "informe a disciplina cujo pré-requisito deseja quebrar",
      });
    if (
      (PEDE_QUEBRA.includes(d.tipo) ||
        d.tipo === "extrapolacao_carga_horaria") &&
      d.relato.length < 20
    )
      ctx.addIssue({
        code: "custom",
        message: "escreva uma justificativa para a solicitação",
      });
    if (d.tipo === "optativa_outro_curso") {
      if (d.optativas.length === 0)
        ctx.addIssue({
          code: "custom",
          message: "informe ao menos uma disciplina optativa",
        });
      if (d.optativas.some((op) => !op.curso || !op.nome || !op.codigo))
        ctx.addIssue({
          code: "custom",
          message:
            "preencha o curso, o nome e o código de cada disciplina optativa",
        });
    }
    if (d.tipo === "outro") {
      if (d.tipoOutro.length === 0)
        ctx.addIssue({
          code: "custom",
          message: 'descreva o tipo de solicitação em "Outro"',
        });
      if (d.relato.length < 20)
        ctx.addIssue({
          code: "custom",
          message: "descreva a situação com mais detalhes",
        });
    }
  });

export type SolicitacaoFormState =
  | { ok: true; protocolo: string }
  | { ok: false; erro: string }
  | undefined;

type Anexo = { tipo: TipoAnexo; file: File };

/** Tipos REAIS aceitos por anexo (conferidos pelos magic bytes). */
const REAIS_ACEITOS: Record<TipoAnexo, TipoArquivo[]> = {
  historico: ["pdf"],
  negativa_sigaa: ["pdf", "png", "jpeg"],
  adicional: ["pdf", "png", "jpeg"],
};

/**
 * Valida os anexos do FormData. Um <input type="file"> vazio chega como File
 * de tamanho 0 — tratado como ausente. Além de presença/tamanho/tipo declarado,
 * confere o conteúdo real: magic bytes, verificação antivírus e, para PDFs, se
 * o arquivo abre de fato — sendo o histórico ainda checado como documento do
 * SIGAA/UFSJ da matrícula informada. A obrigatoriedade do print da negativa
 * depende do tipo da solicitação (ver NEGATIVA_OPCIONAL); quando enviado em um
 * tipo que não o exige, é aceito e guardado normalmente.
 */
async function validarAnexos(
  formData: FormData,
  matricula: string,
  tipoSolicitacao: TipoSolicitacao,
): Promise<
  | { ok: true; anexos: Anexo[]; avisos: string[] }
  | { ok: false; erro: string }
> {
  const anexos: Anexo[] = [];
  const avisos: string[] = [];
  const especs: { campo: string; tipo: TipoAnexo; obrigatorio: boolean }[] = [
    { campo: "historico", tipo: "historico", obrigatorio: true },
    {
      campo: "negativaSigaa",
      tipo: "negativa_sigaa",
      obrigatorio: !NEGATIVA_OPCIONAL.includes(tipoSolicitacao),
    },
    { campo: "adicional", tipo: "adicional", obrigatorio: false },
  ];
  for (const { campo, tipo, obrigatorio } of especs) {
    const file = formData.get(campo);
    const vazio = !(file instanceof File) || file.size === 0;
    if (vazio) {
      if (obrigatorio)
        return { ok: false, erro: `anexe o arquivo: ${ROTULO_ANEXO[tipo]}` };
      continue;
    }
    if (file.size > MAX_ANEXO_BYTES)
      return {
        ok: false,
        erro: `"${ROTULO_ANEXO[tipo]}" excede o limite de 10 MB`,
      };
    // Gate barato pelo content-type declarado pelo navegador (não confiável).
    if (!TIPOS_ACEITOS_ANEXO[tipo].includes(file.type))
      return {
        ok: false,
        erro: `"${ROTULO_ANEXO[tipo]}" deve ser ${
          tipo === "historico" ? "um PDF" : "PDF, PNG ou JPEG"
        }`,
      };

    const bytes = new Uint8Array(await file.arrayBuffer());

    // Magic bytes: o conteúdo real precisa ser de um formato aceito.
    const tipoReal = detectarTipoArquivo(bytes);
    if (!REAIS_ACEITOS[tipo].includes(tipoReal))
      return {
        ok: false,
        erro: `o conteúdo de "${ROTULO_ANEXO[tipo]}" não é ${
          tipo === "historico" ? "um PDF" : "um PDF, PNG ou JPEG"
        } válido (arquivo corrompido ou com extensão trocada).`,
      };

    // Antivírus (opcional; ver lib/antivirus.ts).
    const scan = await escanearVirus(bytes);
    if (!scan.ok) return { ok: false, erro: scan.motivo };

    // PDFs precisam abrir de fato; o histórico é validado como documento SIGAA.
    if (tipoReal === "pdf") {
      if (tipo === "historico") {
        const v = await verificarHistorico(bytes, matricula);
        if (!v.ok) return { ok: false, erro: v.motivo };
        if (v.aviso) avisos.push(v.aviso);
      } else if (!(await abreComoPdf(bytes))) {
        return {
          ok: false,
          erro: `"${ROTULO_ANEXO[tipo]}" não é um PDF válido ou está corrompido.`,
        };
      }
    }

    anexos.push({ tipo, file });
  }
  return { ok: true, anexos, avisos };
}

function sanitizarNomeArquivo(nome: string) {
  return nome.replace(/[^\w.-]+/g, "_").slice(-80) || "arquivo";
}

export async function enviarSolicitacao(
  token: string,
  _prev: SolicitacaoFormState,
  formData: FormData,
): Promise<SolicitacaoFormState> {
  const verificado = await verificarTokenInscricao(token);
  if (!verificado)
    return {
      ok: false,
      erro: "Sua verificação expirou. Volte ao início e verifique o e-mail novamente.",
    };
  const { email } = verificado;

  // Discente identificado na lista do SIGAA: nome, matrícula e CURSO são
  // autoritativos (os campos vêm travados no formulário) — ignora o que veio
  // no FormData; o curso do token vale para discentes fora do espelho.
  const discente = await buscarDiscentePorEmail(email);
  const cursoId = discente?.cursoId ?? verificado.cursoId;

  const ativo = await semestreAtivo(cursoId);
  if (!ativo || !ativo.inscricoesAbertas)
    return { ok: false, erro: "O período de solicitações foi encerrado." };

  const parsed = solicitacaoSchema.safeParse({
    nomeCompleto: discente?.nome ?? formData.get("nomeCompleto"),
    matricula: discente?.matricula ?? formData.get("matricula"),
    tipo: formData.get("tipo"),
    tipoOutro: formData.get("tipoOutro") ?? "",
    relato: formData.get("relato") ?? "",
    disciplinasMatricula: formData.get("disciplinasMatricula") ?? "",
    disciplinasMatriculaSelecao:
      formData.get("disciplinasMatriculaSelecao") ?? "",
    disciplinasDesmatricula: formData.get("disciplinasDesmatricula") ?? "",
    disciplinaQuebra: formData.get("disciplinaQuebra") ?? "",
    optativas: formData.get("optativas") ?? "",
    aceite: formData.get("aceite"),
  });
  if (!parsed.success) return { ok: false, erro: parsed.error.issues[0].message };

  const dados = parsed.data;

  const [{ n: jaEnviadas }] = await db
    .select({ n: count() })
    .from(tables.solicitacao)
    .where(
      and(
        eq(tables.solicitacao.semestreId, ativo.id),
        eq(tables.solicitacao.email, email),
      ),
    );
  if (jaEnviadas >= MAX_SOLICITACOES_POR_SEMESTRE)
    return {
      ok: false,
      erro: "Você atingiu o limite de solicitações neste semestre. Procure a coordenação do curso.",
    };

  const anexosValidados = await validarAnexos(
    formData,
    dados.matricula,
    dados.tipo,
  );
  if (!anexosValidados.ok) return anexosValidados;

  // Insere com retry único em colisão do protocolo (unique, aleatório).
  let solicitacaoId = "";
  let protocolo = "";
  for (let i = 0; i < 2; i++) {
    protocolo = gerarProtocolo(ativo.ano, ativo.numero);
    try {
      const [row] = await db
        .insert(tables.solicitacao)
        .values({
          semestreId: ativo.id,
          protocolo,
          email,
          nomeCompleto: dados.nomeCompleto,
          matricula: dados.matricula,
          tipo: dados.tipo,
          tipoOutro: dados.tipo === "outro" ? dados.tipoOutro : null,
          relato:
            dados.tipo === "outro" ||
            PEDE_QUEBRA.includes(dados.tipo) ||
            dados.tipo === "extrapolacao_carga_horaria"
              ? dados.relato
              : null,
          disciplinasMatricula:
            PEDE_MATRICULA.includes(dados.tipo) || dados.tipo === "outro"
              ? dados.disciplinasMatricula || null
              : null,
          disciplinasMatriculaSelecao:
            PEDE_MATRICULA.includes(dados.tipo) || dados.tipo === "outro"
              ? dados.disciplinasMatriculaSelecao.length
                ? dados.disciplinasMatriculaSelecao
                : null
              : null,
          disciplinasDesmatricula:
            dados.tipo === "outro" ? dados.disciplinasDesmatricula || null : null,
          disciplinaQuebra: PEDE_QUEBRA.includes(dados.tipo)
            ? dados.disciplinaQuebra
            : null,
          optativas:
            dados.tipo === "optativa_outro_curso" ? dados.optativas : null,
        })
        .returning({ id: tables.solicitacao.id });
      solicitacaoId = row.id;
      break;
    } catch (e) {
      if (isUniqueViolation(e) && i === 0) continue;
      throw e;
    }
  }

  for (const { tipo, file } of anexosValidados.anexos) {
    const key = `solicitacoes/${solicitacaoId}/${tipo}-${sanitizarNomeArquivo(file.name)}`;
    await s3.send(
      new PutObjectCommand({
        Bucket: S3_BUCKET,
        Key: key,
        Body: Buffer.from(await file.arrayBuffer()),
        ContentType: file.type,
      }),
    );
    await db.insert(tables.solicitacaoAnexo).values({
      solicitacaoId,
      tipo,
      nomeOriginal: file.name,
      contentType: file.type,
      tamanhoBytes: file.size,
      minioKey: key,
    });
  }

  const tipoRotulo =
    dados.tipo === "outro" ? `Outro: ${dados.tipoOutro}` : ROTULO_TIPO[dados.tipo];

  // Avisos não fatais dos anexos (ex.: matrícula não localizada no histórico):
  // não bloqueiam o envio, mas ficam registrados para a coordenação.
  const { avisos } = anexosValidados;
  if (avisos.length > 0)
    console.warn(`[solicitacao ${protocolo}] avisos: ${avisos.join("; ")}`);

  await registrarEvento({
    acao: "solicitacao.recebida",
    entidade: "solicitacao",
    entidadeId: solicitacaoId,
    cursoId,
    descricao:
      `Solicitação ${protocolo} recebida de ${dados.nomeCompleto} — ${tipoRotulo}` +
      (avisos.length > 0 ? ` (avisos: ${avisos.join("; ")})` : ""),
    ator: email,
    dados: {
      protocolo,
      tipo: dados.tipo,
      matricula: dados.matricula,
      ...(avisos.length > 0 ? { avisos } : {}),
    },
  });

  const curso = await cursoPorId(cursoId);
  await enviarConfirmacaoSolicitacao({
    para: email,
    nome: dados.nomeCompleto,
    matricula: dados.matricula,
    protocolo,
    curso: curso
      ? { nome: curso.nome, emailCoordenacao: curso.emailCoordenacao }
      : undefined,
    tipoRotulo,
    semestre: `${ativo.ano}/${ativo.numero}`,
    disciplinasMatricula:
      PEDE_MATRICULA.includes(dados.tipo) || dados.tipo === "outro"
        ? separarDisciplinas(dados.disciplinasMatricula)
        : undefined,
    optativas:
      dados.tipo === "optativa_outro_curso"
        ? rotulosOptativas({
            optativas: dados.optativas,
            optativaNome: null,
            optativaCodigo: null,
            optativaCurso: null,
          })
        : undefined,
    disciplinasDesmatricula:
      dados.tipo === "outro"
        ? separarDisciplinas(dados.disciplinasDesmatricula)
        : undefined,
    disciplinaQuebra: PEDE_QUEBRA.includes(dados.tipo)
      ? dados.disciplinaQuebra
      : undefined,
    relato:
      dados.tipo === "outro" ||
      PEDE_QUEBRA.includes(dados.tipo) ||
      dados.tipo === "extrapolacao_carga_horaria"
        ? dados.relato
        : undefined,
  });

  revalidatePath("/inscricoes-periodicas");
  return { ok: true, protocolo };
}
