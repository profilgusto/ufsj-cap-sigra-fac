"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, tables } from "@/db";
import { exigirUsuario } from "@/lib/auth";
import { isUniqueViolation } from "@/lib/db-errors";
import { registrarEvento } from "@/lib/log";

const cursoSchema = z.object({
  nome: z.string().trim().min(3, "nome muito curto"),
  sigla: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, "sigla deve conter apenas letras minúsculas, números e hífen"),
  nomeCoordenadoria: z.string().trim().min(3, "informe o nome da coordenadoria"),
  emailCoordenacao: z
    .string()
    .trim()
    .email("email inválido")
    .nullable()
    .or(z.literal("").transform(() => null)),
  nomeCoordenador: z
    .string()
    .trim()
    .nullable()
    .transform((v) => (v ? v : null)),
  ativo: z.boolean(),
});

export type CursoFormState = { error?: string; ok?: string } | undefined;

function lerCampos(formData: FormData) {
  return {
    nome: formData.get("nome"),
    sigla: formData.get("sigla"),
    nomeCoordenadoria: formData.get("nomeCoordenadoria"),
    emailCoordenacao: String(formData.get("emailCoordenacao") ?? ""),
    nomeCoordenador: String(formData.get("nomeCoordenador") ?? ""),
    ativo: formData.get("ativo") === "on" || formData.get("ativo") === "true",
  };
}

/** Cadastra um curso (admin). Sem exclusão: `ativo=false` esconde dos seletores. */
export async function criarCurso(
  _prev: CursoFormState,
  formData: FormData,
): Promise<CursoFormState> {
  const admin = await exigirUsuario("admin");
  const parsed = cursoSchema.safeParse(lerCampos(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  let novo;
  try {
    [novo] = await db.insert(tables.curso).values(parsed.data).returning();
  } catch (e) {
    if (isUniqueViolation(e)) return { error: "já existe um curso com essa sigla" };
    throw e;
  }

  await registrarEvento({
    acao: "curso.criado",
    entidade: "curso",
    entidadeId: novo.id,
    cursoId: novo.id,
    ator: admin.nome,
    descricao: `Curso cadastrado: ${novo.nome} (${novo.sigla})`,
    dados: { nome: novo.nome, sigla: novo.sigla },
  });
  revalidatePath("/cursos-fac");
  return { ok: `curso "${novo.nome}" cadastrado` };
}

/** Atualiza os dados/branding de um curso (admin). */
export async function atualizarCurso(
  id: string,
  _prev: CursoFormState,
  formData: FormData,
): Promise<CursoFormState> {
  const admin = await exigirUsuario("admin");
  const parsed = cursoSchema.safeParse(lerCampos(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  let atualizado;
  try {
    [atualizado] = await db
      .update(tables.curso)
      .set(parsed.data)
      .where(eq(tables.curso.id, id))
      .returning();
  } catch (e) {
    if (isUniqueViolation(e)) return { error: "já existe um curso com essa sigla" };
    throw e;
  }
  if (!atualizado) return { error: "curso não encontrado" };

  await registrarEvento({
    acao: "curso.atualizado",
    entidade: "curso",
    entidadeId: id,
    cursoId: id,
    ator: admin.nome,
    descricao: `Curso atualizado: ${atualizado.nome} (${atualizado.sigla})${atualizado.ativo ? "" : ", inativo"}`,
    dados: { nome: atualizado.nome, sigla: atualizado.sigla, ativo: atualizado.ativo },
  });
  revalidatePath("/cursos-fac");
  return { ok: "curso atualizado" };
}
