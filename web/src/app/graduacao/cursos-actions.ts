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
  periodos: z.coerce.number().int().min(1).max(20),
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
    periodos: formData.get("periodos"),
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
  revalidatePath("/graduacao");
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
  revalidatePath("/graduacao");
  return { ok: "curso atualizado" };
}

/**
 * Grava o PPC vigente de cada período de um curso. `anos[i]` é o ano do PPC
 * que rege o período `i + 1`. Cada PPC vira uma faixa contígua em
 * `vigenteDe`/`vigenteAte` (sem "buracos" nem intercalação), na ordem em que
 * aparecem na lista — como a grade é percorrida do 1º ao último período.
 */
export async function salvarPpcPorPeriodo(
  cursoId: string,
  anos: number[],
): Promise<void> {
  const admin = await exigirUsuario("admin");

  const [curso] = await db
    .select()
    .from(tables.curso)
    .where(eq(tables.curso.id, cursoId));
  if (!curso) return;

  const ppcs = await db
    .select()
    .from(tables.ppc)
    .where(eq(tables.ppc.cursoId, cursoId));
  const anosValidos = new Set(ppcs.map((p) => p.ano));

  if (
    anos.length !== curso.periodos ||
    anos.some((a) => !anosValidos.has(a))
  ) {
    return;
  }

  // Faixas contíguas por PPC, na ordem em que aparecem na sequência de períodos.
  const blocos = new Map<number, { de: number; ate: number }>();
  let i = 0;
  while (i < anos.length) {
    const ano = anos[i];
    let j = i;
    while (j + 1 < anos.length && anos[j + 1] === ano) j++;
    blocos.set(ano, { de: i + 1, ate: j + 1 });
    i = j + 1;
  }

  for (const p of ppcs) {
    const bloco = blocos.get(p.ano);
    await db
      .update(tables.ppc)
      .set({
        vigenteDe: bloco ? bloco.de : null,
        vigenteAte: bloco ? bloco.ate : null,
      })
      .where(eq(tables.ppc.id, p.id));
  }

  await registrarEvento({
    acao: "curso.ppc_por_periodo",
    entidade: "curso",
    entidadeId: curso.id,
    cursoId: curso.id,
    ator: admin.nome,
    descricao: `PPC por período atualizado para ${curso.nome}`,
  });
  revalidatePath("/graduacao");
}
