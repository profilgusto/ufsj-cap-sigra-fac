"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, tables } from "@/db";
import { isUniqueViolation } from "@/lib/db-errors";
import { registrarEvento } from "@/lib/log";
import {
  exigirEdicaoCurso,
  exigirUsuario,
  temAcessoTodosCursos,
} from "@/lib/auth";
import { cursoDaDisciplina } from "@/lib/cursos";
import { formatarNomeProprio } from "@/lib/nome";

const professorSchema = z.object({
  // Sempre gravado em caixa de título ("FULANO DE TAL" → "Fulano de Tal").
  nome: z
    .string()
    .trim()
    .min(3, "nome muito curto")
    .transform(formatarNomeProprio),
  departamento: z.string().trim().min(2, "departamento obrigatório"),
  email: z
    .string()
    .trim()
    // Normaliza antes de validar/gravar: a unicidade do banco diferencia caixa.
    .toLowerCase()
    .email("e-mail inválido")
    .refine((e) => e.endsWith("@ufsj.edu.br"), "use o e-mail institucional (@ufsj.edu.br)"),
});

export type ProfessorFormState = { error?: string; ok?: boolean } | undefined;

export async function criarProfessor(
  _prev: ProfessorFormState,
  formData: FormData,
): Promise<ProfessorFormState> {
  const usuario = await exigirUsuario("coordenacao");
  const parsed = professorSchema.safeParse({
    nome: formData.get("nome"),
    departamento: formData.get("departamento"),
    email: formData.get("email"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }
  let novoId: string;
  try {
    const [row] = await db
      .insert(tables.professor)
      .values(parsed.data)
      .returning({ id: tables.professor.id });
    novoId = row.id;
  } catch (e) {
    if (isUniqueViolation(e)) return { error: "e-mail já cadastrado" };
    throw e;
  }
  await registrarEvento({
    acao: "professor.criado",
    entidade: "professor",
    entidadeId: novoId,
    ator: usuario.nome,
    descricao: `Professor cadastrado: ${parsed.data.nome} (${parsed.data.email})`,
    dados: { nome: parsed.data.nome, email: parsed.data.email, departamento: parsed.data.departamento },
  });
  revalidatePath("/professores");
  return { ok: true };
}

/** Edição de um professor já cadastrado (nome, departamento, e-mail). */
export async function atualizarProfessor(
  id: string,
  campos: { nome: string; departamento: string; email: string },
): Promise<{ error?: string; ok?: boolean }> {
  const usuario = await exigirUsuario("coordenacao");
  const parsed = professorSchema.safeParse(campos);
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }
  const [antes] = await db
    .select()
    .from(tables.professor)
    .where(eq(tables.professor.id, id));
  if (!antes) return { error: "professor não encontrado" };

  try {
    await db
      .update(tables.professor)
      .set(parsed.data)
      .where(eq(tables.professor.id, id));
  } catch (e) {
    if (isUniqueViolation(e)) return { error: "e-mail já cadastrado" };
    throw e;
  }
  await registrarEvento({
    acao: "professor.atualizado",
    entidade: "professor",
    entidadeId: id,
    ator: usuario.nome,
    descricao: `Professor atualizado: ${antes.nome} (${antes.email})`,
    dados: {
      antes: {
        nome: antes.nome,
        email: antes.email,
        departamento: antes.departamento,
      },
      depois: parsed.data,
    },
  });
  revalidatePath("/professores");
  return { ok: true };
}

export async function removerProfessor(id: string) {
  // Remoção afeta as atribuições de TODOS os cursos — restrita a admin/SIGRA.
  const usuario = await exigirUsuario("coordenacao");
  if (!temAcessoTodosCursos(usuario)) {
    throw new Error("remoção de professor restrita a admin ou coordenação SIGRA");
  }
  const [prof] = await db
    .select({ nome: tables.professor.nome, email: tables.professor.email })
    .from(tables.professor)
    .where(eq(tables.professor.id, id));
  if (!prof) return;

  await db.delete(tables.professor).where(eq(tables.professor.id, id));
  await registrarEvento({
    acao: "professor.removido",
    entidade: "professor",
    entidadeId: id,
    ator: usuario.nome,
    descricao: `Professor removido: ${prof.nome} (${prof.email})`,
    dados: { nome: prof.nome, email: prof.email },
  });
  revalidatePath("/professores");
}

/**
 * Rótulos legíveis (professor, disciplina, semestre) para descrever eventos
 * de atribuição/remoção na trilha de auditoria.
 */
async function rotulosAtribuicao(
  professorId: string,
  disciplinaId: string,
  semestreId: string,
) {
  const [prof] = await db
    .select({ nome: tables.professor.nome })
    .from(tables.professor)
    .where(eq(tables.professor.id, professorId));
  const [disc] = await db
    .select({ nome: tables.disciplina.componenteCurricular })
    .from(tables.disciplina)
    .where(eq(tables.disciplina.id, disciplinaId));
  const [sem] = await db
    .select({ ano: tables.semestre.ano, numero: tables.semestre.numero })
    .from(tables.semestre)
    .where(eq(tables.semestre.id, semestreId));
  return {
    professor: prof?.nome ?? "professor desconhecido",
    disciplina: disc?.nome ?? "disciplina desconhecida",
    semestre: sem ? `${sem.ano}/${sem.numero}` : "semestre desconhecido",
  };
}

/**
 * Garante a oferta (disciplina × semestre) e retorna seu id. Lança se a
 * disciplina e o semestre forem de cursos diferentes — os dois únicos
 * criadores de oferta (este e o de /ofertas) mantêm o invariante.
 */
async function garantirOferta(
  disciplinaId: string,
  semestreId: string,
): Promise<string> {
  const [sem] = await db
    .select({ cursoId: tables.semestre.cursoId })
    .from(tables.semestre)
    .where(eq(tables.semestre.id, semestreId));
  if (!sem) throw new Error("semestre não encontrado");
  if (sem.cursoId !== (await cursoDaDisciplina(disciplinaId))) {
    throw new Error("disciplina e semestre pertencem a cursos diferentes");
  }
  const [existente] = await db
    .select({ id: tables.oferta.id })
    .from(tables.oferta)
    .where(
      and(
        eq(tables.oferta.disciplinaId, disciplinaId),
        eq(tables.oferta.semestreId, semestreId),
      ),
    );
  if (existente) return existente.id;

  const [nova] = await db
    .insert(tables.oferta)
    .values({ disciplinaId, semestreId })
    .returning({ id: tables.oferta.id });

  const { disciplina, semestre } = await rotulosAtribuicao(
    "",
    disciplinaId,
    semestreId,
  );
  await registrarEvento({
    acao: "oferta.criada",
    entidade: "oferta",
    entidadeId: nova.id,
    cursoId: sem.cursoId,
    descricao: `Oferta criada: "${disciplina}" em ${semestre}`,
    dados: { disciplinaId, semestreId },
  });
  return nova.id;
}

/** Atribui uma disciplina lecionada ao professor no semestre informado. */
export async function adicionarDisciplinaLecionada(
  professorId: string,
  disciplinaId: string,
  semestreId: string,
) {
  const cursoId = await cursoDaDisciplina(disciplinaId);
  const usuario = await exigirEdicaoCurso(cursoId);
  const ofertaId = await garantirOferta(disciplinaId, semestreId);
  const [inserida] = await db
    .insert(tables.ofertaProfessor)
    .values({ ofertaId, professorId })
    .onConflictDoNothing()
    .returning({ ofertaId: tables.ofertaProfessor.ofertaId });

  if (inserida) {
    const r = await rotulosAtribuicao(professorId, disciplinaId, semestreId);
    await registrarEvento({
      acao: "oferta.professor_atribuido",
      entidade: "oferta",
      entidadeId: ofertaId,
      cursoId,
      ator: usuario.nome,
      descricao: `Disciplina "${r.disciplina}" atribuída a ${r.professor} em ${r.semestre}`,
      dados: { professorId, disciplinaId, semestreId },
    });
  }
  revalidatePath("/professores");
}

/** Remove a disciplina lecionada pelo professor no semestre informado. */
export async function removerDisciplinaLecionada(
  professorId: string,
  disciplinaId: string,
  semestreId: string,
) {
  const cursoId = await cursoDaDisciplina(disciplinaId);
  const usuario = await exigirEdicaoCurso(cursoId);
  const [oferta] = await db
    .select({ id: tables.oferta.id })
    .from(tables.oferta)
    .where(
      and(
        eq(tables.oferta.disciplinaId, disciplinaId),
        eq(tables.oferta.semestreId, semestreId),
      ),
    );
  if (!oferta) return;

  const [removida] = await db
    .delete(tables.ofertaProfessor)
    .where(
      and(
        eq(tables.ofertaProfessor.ofertaId, oferta.id),
        eq(tables.ofertaProfessor.professorId, professorId),
      ),
    )
    .returning({ ofertaId: tables.ofertaProfessor.ofertaId });

  if (removida) {
    const r = await rotulosAtribuicao(professorId, disciplinaId, semestreId);
    await registrarEvento({
      acao: "oferta.professor_removido",
      entidade: "oferta",
      entidadeId: oferta.id,
      cursoId,
      ator: usuario.nome,
      descricao: `Disciplina "${r.disciplina}" removida de ${r.professor} em ${r.semestre}`,
      dados: { professorId, disciplinaId, semestreId },
    });
  }
  revalidatePath("/professores");
}
