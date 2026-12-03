"use server";

import { and, count, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, tables } from "@/db";
import { exigirUsuario } from "@/lib/auth";
import { isUniqueViolation } from "@/lib/db-errors";
import { registrarEvento } from "@/lib/log";
import { aplicarGradeNoPpc, gravarGrade } from "@/lib/ppc-grade-db";
import { PPC_SEM_PERIODOS } from "@/lib/ppc-grade";
import { semestreDoCurso, sincronizarSemestres } from "@/lib/semestre";

const cursoSchema = z.object({
  nome: z.string().trim().min(3, "nome muito curto"),
  sigla: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, "sigla deve conter apenas letras minúsculas, números e hífen"),
  // Gravada em caixa alta: é o cabeçalho do PDF. A tela a exibe com iniciais.
  nomeCoordenadoria: z
    .string()
    .trim()
    .min(3, "informe o nome da coordenadoria")
    .transform((v) => v.toUpperCase()),
  emailCoordenacao: z
    .string()
    .trim()
    .email("e-mail inválido")
    .nullable()
    .or(z.literal("").transform(() => null)),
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
    ativo: formData.get("ativo") === "on" || formData.get("ativo") === "true",
    periodos: formData.get("periodos"),
  };
}

/** Cadastra um curso (admin). Sem exclusão: `ativo=false` esconde dos seletores. */
export async function criarCurso(
  _prev: CursoFormState,
  formData: FormData,
): Promise<CursoFormState> {
  const admin = await exigirUsuario("sigra");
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
  // O curso novo ganha os semestres letivos do CAP, com o vigente atual.
  await sincronizarSemestres();
  revalidatePath("/graduacao");
  return { ok: `curso "${novo.nome}" cadastrado` };
}

/** Atualiza os dados/branding de um curso (admin). */
export async function atualizarCurso(
  id: string,
  _prev: CursoFormState,
  formData: FormData,
): Promise<CursoFormState> {
  const admin = await exigirUsuario("sigra");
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
 * Grava a grade PPC por período de um curso NUM SEMESTRE. `anos[i]` é o ano do
 * PPC que rege o período `i + 1` naquele semestre. Se o semestre é o vigente,
 * a grade também é espelhada em `ppc.vigenteDe/Ate` (lido pelo resto do app).
 */
export async function salvarPpcPorPeriodo(
  cursoId: string,
  semestreId: string,
  anos: number[],
): Promise<void> {
  const admin = await exigirUsuario("sigra");

  const [curso] = await db
    .select()
    .from(tables.curso)
    .where(eq(tables.curso.id, cursoId));
  const semestre = await semestreDoCurso(cursoId, semestreId);
  if (!curso || !semestre) return;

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

  await gravarGrade(cursoId, semestreId, anos);
  // A grade do semestre vigente é a que o restante do app lê (ppc.vigente_*).
  if (semestre.ativo) await aplicarGradeNoPpc(cursoId, anos);

  await registrarEvento({
    acao: "curso.ppc_por_periodo",
    entidade: "curso",
    entidadeId: curso.id,
    cursoId: curso.id,
    ator: admin.nome,
    descricao: `PPC por período de ${semestre.ano}/${semestre.numero} atualizado para ${curso.nome}`,
    dados: { semestre: `${semestre.ano}/${semestre.numero}`, anos },
  });
  revalidatePath("/graduacao");
}

const camposEditaveis = {
  nome: cursoSchema.shape.nome,
  sigla: cursoSchema.shape.sigla,
  nomeCoordenadoria: cursoSchema.shape.nomeCoordenadoria,
  emailCoordenacao: cursoSchema.shape.emailCoordenacao,
};

export type CampoCurso = keyof typeof camposEditaveis;

const ROTULO_CAMPO: Record<CampoCurso, string> = {
  nome: "nome",
  sigla: "sigla",
  nomeCoordenadoria: "coordenadoria",
  emailCoordenacao: "e-mail da coordenação",
};

/** Altera um único campo de um curso (admin) — edição célula a célula da tabela. */
export async function atualizarCampoCurso(
  id: string,
  campo: CampoCurso,
  valor: string,
): Promise<{ error?: string }> {
  const admin = await exigirUsuario("sigra");
  const parsed = camposEditaveis[campo].safeParse(valor);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  let atualizado;
  try {
    [atualizado] = await db
      .update(tables.curso)
      .set({ [campo]: parsed.data })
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
    descricao: `Curso ${atualizado.nome}: ${ROTULO_CAMPO[campo]} alterado(a)`,
    dados: { campo, valor: parsed.data },
  });
  revalidatePath("/graduacao");
  return {};
}

/**
 * Cadastra um PPC (ano) no curso (admin). Nasce sem períodos: passa a valer
 * quando for atribuído a períodos em "PPC por período".
 */
export async function adicionarPpc(
  cursoId: string,
  ano: number,
): Promise<{ error?: string }> {
  const admin = await exigirUsuario("sigra");
  if (!Number.isInteger(ano) || ano < 1990 || ano > 2100) {
    return { error: "informe um ano válido (ex.: 2023)" };
  }
  const [curso] = await db.select().from(tables.curso).where(eq(tables.curso.id, cursoId));
  if (!curso) return { error: "curso não encontrado" };

  try {
    await db.insert(tables.ppc).values({
      cursoId,
      ano,
      rotulo: `Estrutura Curricular ${ano}`,
      vigenteDe: PPC_SEM_PERIODOS,
      vigenteAte: PPC_SEM_PERIODOS,
    });
  } catch (e) {
    if (isUniqueViolation(e)) return { error: `PPC${ano} já está cadastrado` };
    throw e;
  }

  await registrarEvento({
    acao: "curso.atualizado",
    entidade: "curso",
    entidadeId: cursoId,
    cursoId,
    ator: admin.nome,
    descricao: `Curso ${curso.nome}: PPC${ano} cadastrado`,
    dados: { ppc: ano },
  });
  revalidatePath("/graduacao");
  return {};
}

/** Remove um PPC do curso (admin), desde que não tenha disciplinas. */
export async function removerPpc(
  cursoId: string,
  ano: number,
): Promise<{ error?: string }> {
  const admin = await exigirUsuario("sigra");
  const [ppc] = await db
    .select()
    .from(tables.ppc)
    .where(and(eq(tables.ppc.cursoId, cursoId), eq(tables.ppc.ano, ano)));
  if (!ppc) return { error: "PPC não encontrado" };

  const [{ total }] = await db
    .select({ total: count() })
    .from(tables.disciplina)
    .where(eq(tables.disciplina.ppcId, ppc.id));
  if (total > 0) {
    return {
      error: `PPC${ano} tem ${total} disciplina(s) cadastrada(s) e não pode ser removido`,
    };
  }

  await db.delete(tables.semestrePpc).where(eq(tables.semestrePpc.ppcId, ppc.id));
  await db.delete(tables.ppc).where(eq(tables.ppc.id, ppc.id));
  const [curso] = await db.select().from(tables.curso).where(eq(tables.curso.id, cursoId));
  await registrarEvento({
    acao: "curso.atualizado",
    entidade: "curso",
    entidadeId: cursoId,
    cursoId,
    ator: admin.nome,
    descricao: `Curso ${curso?.nome ?? ""}: PPC${ano} removido`,
    dados: { ppc: ano },
  });
  revalidatePath("/graduacao");
  return {};
}
