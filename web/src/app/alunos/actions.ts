"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, tables } from "@/db";
import { exigirEdicaoCurso } from "@/lib/auth";
import { isUniqueViolation } from "@/lib/db-errors";
import { registrarEvento } from "@/lib/log";
import { formatarNomeProprio } from "@/lib/nome";
import { extrairAlunosDoPdf } from "@/lib/alunos-pdf";
import {
  preverSincronizacao,
  sincronizarAlunos,
  type PreviaSync,
  type ResultadoSync,
} from "@/lib/alunos-sync";

export type SyncFormState =
  | { ok: true; resultado: ResultadoSync }
  | { ok: false; error: string }
  | undefined;

export type PreviaFormState =
  | { ok: true; previa: PreviaSync }
  | { ok: false; error: string };

/** Valida o PDF e extrai a lista, comum à prévia e à gravação. */
async function lerPdf(
  formData: FormData,
): Promise<
  | { ok: true; extraidos: Awaited<ReturnType<typeof extrairAlunosDoPdf>> }
  | { ok: false; error: string }
> {
  const arquivo = formData.get("pdf");
  if (!(arquivo instanceof File) || arquivo.size === 0) {
    return { ok: false, error: "selecione o PDF exportado do SIGAA" };
  }
  if (arquivo.type !== "application/pdf" && !arquivo.name.endsWith(".pdf")) {
    return { ok: false, error: "o arquivo deve ser um PDF" };
  }
  try {
    const extraidos = await extrairAlunosDoPdf(
      new Uint8Array(await arquivo.arrayBuffer()),
    );
    return { ok: true, extraidos };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "falha ao ler o PDF",
    };
  }
}

/**
 * Etapa 1 do upload: valida o PDF, extrai a lista e calcula a prévia do que
 * mudaria (adições/remoções/atualizações) — sem tocar no banco. O usuário
 * confere e só então confirma via {@link atualizarListaDeAlunos}.
 */
export async function analisarListaDeAlunos(
  formData: FormData,
): Promise<PreviaFormState> {
  const cursoId = String(formData.get("cursoId") ?? "");
  if (!cursoId) return { ok: false, error: "curso não informado" };
  await exigirEdicaoCurso(cursoId);
  const lido = await lerPdf(formData);
  if (!lido.ok) return lido;
  return { ok: true, previa: await preverSincronizacao(lido.extraidos, cursoId) };
}

/**
 * Etapa 2 do upload (confirmação): recebe de novo o PDF, revalida/reextrai e
 * espelha a tabela `aluno` nele (insere novos, atualiza mudados, remove
 * ausentes). Reextrair na confirmação — em vez de confiar na prévia enviada
 * pelo cliente — garante que só dados validados no servidor cheguem ao banco.
 */
export async function atualizarListaDeAlunos(
  _prev: SyncFormState,
  formData: FormData,
): Promise<SyncFormState> {
  const cursoId = String(formData.get("cursoId") ?? "");
  if (!cursoId) return { ok: false, error: "curso não informado" };
  await exigirEdicaoCurso(cursoId);
  const lido = await lerPdf(formData);
  if (!lido.ok) return lido;

  const arquivo = formData.get("pdf") as File;
  const resultado = await sincronizarAlunos(
    lido.extraidos,
    arquivo.name,
    cursoId,
  );
  revalidatePath("/alunos");
  return { ok: true, resultado };
}

// ---------------------------------------------------------------------------
// Cadastro, edição e exclusão manual de registros (modo edição)
// ---------------------------------------------------------------------------

const alunoSchema = z.object({
  matricula: z
    .string()
    .trim()
    .regex(/^\d{6,10}$/, "matrícula deve ter de 6 a 10 dígitos"),
  nome: z
    .string()
    .trim()
    .min(3, "nome muito curto")
    .transform(formatarNomeProprio),
  // Obrigatório e institucional de discente.
  email: z
    .string()
    .trim()
    .min(1, "e-mail obrigatório")
    .email("e-mail inválido")
    .transform((v) => v.toLowerCase())
    .refine(
      (e) => e.endsWith("@aluno.ufsj.edu.br"),
      "use o e-mail institucional (@aluno.ufsj.edu.br)",
    ),
  periodoIngresso: z
    .string()
    .trim()
    .regex(/^\d{4}\.[12]$/, "ingresso no formato AAAA.P (ex.: 2022.2)"),
});

export type AlunoCampos = {
  matricula: string;
  nome: string;
  email: string;
  periodoIngresso: string;
};

export type AlunoFormState = { error?: string; ok?: boolean } | undefined;

export async function criarAluno(
  _prev: AlunoFormState,
  formData: FormData,
): Promise<AlunoFormState> {
  const cursoId = String(formData.get("cursoId") ?? "");
  if (!cursoId) return { error: "curso não informado" };
  const usuario = await exigirEdicaoCurso(cursoId);
  const parsed = alunoSchema.safeParse({
    matricula: formData.get("matricula"),
    nome: formData.get("nome"),
    email: formData.get("email") ?? "",
    periodoIngresso: formData.get("periodoIngresso"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  let novoId: string;
  try {
    const [row] = await db
      .insert(tables.aluno)
      .values({ ...parsed.data, cursoId })
      .returning({ id: tables.aluno.id });
    novoId = row.id;
  } catch (e) {
    if (isUniqueViolation(e)) return { error: "matrícula já cadastrada" };
    throw e;
  }
  await registrarEvento({
    acao: "aluno.criado",
    entidade: "aluno",
    entidadeId: novoId,
    cursoId,
    ator: usuario.nome,
    descricao: `Aluno cadastrado: ${parsed.data.nome} (${parsed.data.matricula})`,
    dados: parsed.data,
  });
  revalidatePath("/alunos");
  return { ok: true };
}

export async function atualizarAluno(
  id: string,
  campos: AlunoCampos,
): Promise<{ error?: string; ok?: boolean }> {
  const [antes] = await db
    .select()
    .from(tables.aluno)
    .where(eq(tables.aluno.id, id));
  if (!antes) return { error: "aluno não encontrado" };
  const usuario = await exigirEdicaoCurso(antes.cursoId);

  // Registros antigos podem ter e-mail vazio/fora do padrão (vindos do PDF):
  // a regra só vale para o e-mail se ele estiver sendo alterado.
  const emailInalterado = campos.email.trim() === (antes.email ?? "");
  const parsed = emailInalterado
    ? alunoSchema
        .extend({ email: z.string().transform((v) => v.trim() || null) })
        .safeParse(campos)
    : alunoSchema.safeParse(campos);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  try {
    await db.update(tables.aluno).set(parsed.data).where(eq(tables.aluno.id, id));
  } catch (e) {
    if (isUniqueViolation(e)) return { error: "matrícula já cadastrada" };
    throw e;
  }
  await registrarEvento({
    acao: "aluno.atualizado",
    entidade: "aluno",
    entidadeId: id,
    cursoId: antes.cursoId,
    ator: usuario.nome,
    descricao: `Aluno atualizado: ${antes.nome} (${antes.matricula})`,
    dados: {
      antes: {
        matricula: antes.matricula,
        nome: antes.nome,
        email: antes.email,
        periodoIngresso: antes.periodoIngresso,
      },
      depois: parsed.data,
    },
  });
  revalidatePath("/alunos");
  return { ok: true };
}

export async function removerAluno(id: string) {
  const [aluno] = await db
    .select()
    .from(tables.aluno)
    .where(eq(tables.aluno.id, id));
  if (!aluno) return;
  const usuario = await exigirEdicaoCurso(aluno.cursoId);

  await db.delete(tables.aluno).where(eq(tables.aluno.id, id));
  await registrarEvento({
    acao: "aluno.removido",
    entidade: "aluno",
    entidadeId: id,
    cursoId: aluno.cursoId,
    ator: usuario.nome,
    descricao: `Aluno removido: ${aluno.nome} (${aluno.matricula})`,
    dados: {
      matricula: aluno.matricula,
      nome: aluno.nome,
      email: aluno.email,
      periodoIngresso: aluno.periodoIngresso,
    },
  });
  revalidatePath("/alunos");
}
