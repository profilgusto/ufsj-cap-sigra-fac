"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, tables } from "@/db";
import { registrarEvento } from "@/lib/log";
import { exigirEdicaoCurso } from "@/lib/auth";
import { cursoDaDisciplina, cursoDaOferta } from "@/lib/cursos";
import { rotuloOferta } from "@/lib/oferta";
import { semestreDoCurso } from "@/lib/semestre";
import { gradeEfetiva } from "@/lib/ppc-grade-db";
import { disciplinaNaGrade } from "@/lib/ppc-grade";

/**
 * Garante a oferta (disciplina × semestre escolhido) e retorna seu id. O
 * semestre precisa ser do curso DA DISCIPLINA (o id vem do cliente).
 */
async function garantirOferta(
  disciplinaId: string,
  cursoId: string,
  semestreId: string,
): Promise<string | null> {
  const ativo = await semestreDoCurso(cursoId, semestreId);
  if (!ativo) return null;

  const [existente] = await db
    .select({ id: tables.oferta.id })
    .from(tables.oferta)
    .where(
      and(
        eq(tables.oferta.disciplinaId, disciplinaId),
        eq(tables.oferta.semestreId, ativo.id),
      ),
    );
  if (existente) return existente.id;

  // Só se oferta disciplina do PPC que a grade "PPC por período" define para o
  // período dela neste semestre (o id vem do cliente).
  const [d] = await db
    .select({ periodo: tables.disciplina.periodo, ppcAno: tables.ppc.ano })
    .from(tables.disciplina)
    .innerJoin(tables.ppc, eq(tables.disciplina.ppcId, tables.ppc.id))
    .where(eq(tables.disciplina.id, disciplinaId));
  if (!d) return null;
  const grade = await gradeEfetiva(cursoId, semestreId);
  if (!disciplinaNaGrade(d.periodo, d.ppcAno, grade.anos)) return null;

  const [nova] = await db
    .insert(tables.oferta)
    .values({ disciplinaId, semestreId: ativo.id })
    .returning({ id: tables.oferta.id });
  await registrarEvento({
    acao: "oferta.criada",
    entidade: "oferta",
    entidadeId: nova.id,
    cursoId,
    descricao: `Oferta criada: ${await rotuloOferta(nova.id)}`,
    dados: { disciplinaId, semestreId: ativo.id },
  });
  return nova.id;
}

export async function atribuirProfessor(formData: FormData) {
  const disciplinaId = String(formData.get("disciplinaId") ?? "");
  const professorId = String(formData.get("professorId") ?? "");
  const semestreId = String(formData.get("semestreId") ?? "");
  if (!disciplinaId || !professorId || !semestreId) return;

  const cursoId = await cursoDaDisciplina(disciplinaId);
  const usuario = await exigirEdicaoCurso(cursoId);
  const ofertaId = await garantirOferta(disciplinaId, cursoId, semestreId);
  if (!ofertaId) return;

  const [inserida] = await db
    .insert(tables.ofertaProfessor)
    .values({ ofertaId, professorId })
    .onConflictDoNothing()
    .returning({ ofertaId: tables.ofertaProfessor.ofertaId });

  if (inserida) {
    const [prof] = await db
      .select({ nome: tables.professor.nome })
      .from(tables.professor)
      .where(eq(tables.professor.id, professorId));
    await registrarEvento({
      acao: "oferta.professor_atribuido",
      entidade: "oferta",
      entidadeId: ofertaId,
      cursoId,
      ator: usuario.nome,
      descricao: `${prof?.nome ?? "Docente"} atribuído à oferta ${await rotuloOferta(ofertaId)}`,
      dados: { professorId, disciplinaId },
    });
  }
  revalidatePath("/ofertas");
}

export async function removerAtribuicao(ofertaId: string, professorId: string) {
  const cursoId = await cursoDaOferta(ofertaId);
  const usuario = await exigirEdicaoCurso(cursoId);
  const [removida] = await db
    .delete(tables.ofertaProfessor)
    .where(
      and(
        eq(tables.ofertaProfessor.ofertaId, ofertaId),
        eq(tables.ofertaProfessor.professorId, professorId),
      ),
    )
    .returning({ ofertaId: tables.ofertaProfessor.ofertaId });

  if (removida) {
    const [prof] = await db
      .select({ nome: tables.professor.nome })
      .from(tables.professor)
      .where(eq(tables.professor.id, professorId));
    await registrarEvento({
      acao: "oferta.professor_removido",
      entidade: "oferta",
      entidadeId: ofertaId,
      cursoId,
      ator: usuario.nome,
      descricao: `${prof?.nome ?? "Docente"} removido da oferta ${await rotuloOferta(ofertaId)}`,
      dados: { professorId },
    });
  }
  revalidatePath("/ofertas");
}
