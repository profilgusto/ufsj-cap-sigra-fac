"use server";

import { and, asc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, tables } from "@/db";
import { registrarEvento } from "@/lib/log";
import { exigirEdicaoCurso } from "@/lib/auth";
import { cursoDaDisciplina, cursoDaOferta } from "@/lib/cursos";
import { rotuloOferta } from "@/lib/oferta";
import { ehUuid } from "@/lib/uuid";
import { semestreDoCurso } from "@/lib/semestre";
import { gradeEfetiva } from "@/lib/ppc-grade-db";
import { disciplinaNaGrade } from "@/lib/ppc-grade";

/**
 * Cria uma oferta (disciplina × semestre escolhido) e retorna seu id. Uma
 * disciplina pode ter várias ofertas (turmas) no mesmo semestre, então não
 * procura por existente: quem chama decide. O semestre precisa ser do curso DA
 * DISCIPLINA (o id vem do cliente).
 */
async function criarOferta(
  disciplinaId: string,
  cursoId: string,
  semestreId: string,
): Promise<string | null> {
  const ativo = await semestreDoCurso(cursoId, semestreId);
  if (!ativo) return null;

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

/**
 * Oferta da disciplina no semestre — a primeira (por criação), se houver mais
 * de uma turma — ou, não havendo, uma nova. Usada por quem não distingue turmas.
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
    )
    .orderBy(asc(tables.oferta.criadoEm))
    .limit(1);
  if (existente) return existente.id;
  return criarOferta(disciplinaId, cursoId, semestreId);
}

/**
 * "Nova turma de disciplina": cria mais uma oferta (turma) da disciplina no semestre, mesmo
 * que ela já tenha outra. Cada oferta tem plano, docentes e link próprios.
 */
export async function novaOferta(
  disciplinaId: string,
  semestreId: string,
): Promise<{ error?: string; ofertaId?: string }> {
  if (!ehUuid(disciplinaId) || !ehUuid(semestreId)) {
    return { error: "Dados inválidos." };
  }
  const cursoId = await cursoDaDisciplina(disciplinaId);
  await exigirEdicaoCurso(cursoId);
  const id = await criarOferta(disciplinaId, cursoId, semestreId);
  if (!id) return { error: "Disciplina fora da grade deste semestre." };
  revalidatePath("/ofertas");
  // O id deixa a tela destacar a linha recém-criada.
  return { ofertaId: id };
}

/**
 * Marca a disciplina como ofertada (cria a oferta do semestre) ou não ofertada
 * (apaga A oferta indicada por `ofertaId`, com as atribuições de docentes — a
 * disciplina pode ter outras turmas, que ficam). Recusa desfazer uma oferta
 * cujo plano de ensino já andou (link enviado, rascunho, PDF…), para não
 * perder esse trâmite.
 */
export async function definirOferta(
  disciplinaId: string,
  semestreId: string,
  ofertada: boolean,
  ofertaId?: string,
): Promise<{ error?: string }> {
  if (!ehUuid(disciplinaId) || !ehUuid(semestreId)) {
    return { error: "Dados inválidos." };
  }
  if (ofertaId !== undefined && !ehUuid(ofertaId)) {
    return { error: "Dados inválidos." };
  }
  const cursoId = await cursoDaDisciplina(disciplinaId);
  const usuario = await exigirEdicaoCurso(cursoId);

  if (ofertada) {
    const id = await garantirOferta(disciplinaId, cursoId, semestreId);
    if (!id) return { error: "Disciplina fora da grade deste semestre." };
    revalidatePath("/ofertas");
    return {};
  }

  const ativo = await semestreDoCurso(cursoId, semestreId);
  if (!ativo) return { error: "Semestre inválido." };
  if (!ofertaId) return { error: "Dados inválidos." };
  // A oferta tem de ser desta disciplina e deste semestre (o id vem do cliente).
  const [existente] = await db
    .select({ id: tables.oferta.id, status: tables.oferta.status })
    .from(tables.oferta)
    .where(
      and(
        eq(tables.oferta.id, ofertaId),
        eq(tables.oferta.disciplinaId, disciplinaId),
        eq(tables.oferta.semestreId, ativo.id),
      ),
    );
  if (!existente) return {};
  if (existente.status !== "aguardando_link") {
    return {
      error:
        "O plano de ensino desta oferta já foi iniciado; não é possível marcá-la como não ofertada.",
    };
  }
  const rotulo = await rotuloOferta(existente.id);
  try {
    await db.delete(tables.oferta).where(eq(tables.oferta.id, existente.id));
  } catch {
    return {
      error: "Esta oferta tem registros vinculados e não pôde ser removida.",
    };
  }
  await registrarEvento({
    acao: "oferta.removida",
    entidade: "oferta",
    entidadeId: existente.id,
    cursoId,
    ator: usuario.nome,
    descricao: `Oferta removida: ${rotulo}`,
    dados: { disciplinaId, semestreId: ativo.id },
  });
  revalidatePath("/ofertas");
  return {};
}

export async function atribuirProfessor(formData: FormData) {
  const disciplinaId = String(formData.get("disciplinaId") ?? "");
  const professorId = String(formData.get("professorId") ?? "");
  const semestreId = String(formData.get("semestreId") ?? "");
  const ofertaIdForm = String(formData.get("ofertaId") ?? "");
  if (!disciplinaId || !professorId || !semestreId) return;
  if (!ehUuid(disciplinaId) || !ehUuid(professorId) || !ehUuid(semestreId))
    return;

  const cursoId = await cursoDaDisciplina(disciplinaId);
  const usuario = await exigirEdicaoCurso(cursoId);
  let ofertaId: string | null;
  if (ofertaIdForm) {
    // Turma específica: a oferta tem de ser desta disciplina e deste semestre.
    if (!ehUuid(ofertaIdForm)) return;
    const [o] = await db
      .select({ id: tables.oferta.id })
      .from(tables.oferta)
      .where(
        and(
          eq(tables.oferta.id, ofertaIdForm),
          eq(tables.oferta.disciplinaId, disciplinaId),
          eq(tables.oferta.semestreId, semestreId),
        ),
      );
    ofertaId = o?.id ?? null;
  } else {
    // Atribuir docente a disciplina ainda não ofertada a torna ofertada: a
    // oferta é criada na hora (respeitando a grade do semestre).
    ofertaId = await garantirOferta(disciplinaId, cursoId, semestreId);
  }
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
