"use server";

import { and, count, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, tables } from "@/db";
import { registrarEvento } from "@/lib/log";
import {
  aplicarGradeNoPpc,
  gradeEfetiva,
  gravarGrade,
  ofertarObrigatorias,
} from "@/lib/ppc-grade-db";
import { avancarGrade } from "@/lib/ppc-grade";
import { exigirUsuario } from "@/lib/auth";
import { proximoSemestre, sincronizarSemestres } from "@/lib/semestre";

const semestreSchema = z.object({
  ano: z.coerce.number().int().min(2010).max(2100),
  numero: z.coerce.number().int().min(1).max(2),
});

/**
 * Cria o semestre seguinte ao mais recente (o servidor decide qual é — nada
 * vem do cliente) em TODOS os cursos do CAP. Cada curso herda a grade "PPC por
 * período" do semestre anterior, com o PPC da esquerda empurrando o da direita
 * um período (ver `avancarGrade`).
 */
export async function criarProximoSemestre(): Promise<{ ano?: number; numero?: number; error?: string }> {
  const usuario = await exigirUsuario("sigra");

  const existentes = await db.select().from(tables.semestre);
  const novo = proximoSemestre(existentes, new Date().getFullYear());
  const cursos = await db.select({ id: tables.curso.id }).from(tables.curso);

  const criadas = await db
    .insert(tables.semestre)
    .values(cursos.map((c) => ({ cursoId: c.id, ...novo })))
    .onConflictDoNothing()
    .returning({ id: tables.semestre.id, cursoId: tables.semestre.cursoId });
  if (criadas.length === 0) return { error: "o semestre já existe" };

  // Herança da grade: parte da grade do semestre imediatamente anterior de
  // cada curso e a grava como grade própria do novo semestre.
  for (const c of criadas) {
    const anterior = existentes
      .filter((e) => e.cursoId === c.cursoId)
      .sort((a, b) => b.ano - a.ano || b.numero - a.numero)[0];
    if (!anterior) continue;
    const grade = await gradeEfetiva(c.cursoId, anterior.id);
    if (grade.anos.length === 0 || grade.anos.includes(0)) continue;
    await gravarGrade(c.cursoId, c.id, avancarGrade(grade.anos));
  }

  // Por padrão, as obrigatórias da grade do novo semestre já nascem ofertadas.
  for (const c of criadas) await ofertarObrigatorias(c.cursoId, c.id);

  await registrarEvento({
    acao: "semestre.criado",
    entidade: "semestre",
    ator: usuario.nome,
    descricao: `Semestre criado: ${novo.ano}/${novo.numero} (todos os cursos)`,
    dados: novo,
  });
  await sincronizarSemestres();
  revalidatePath("/graduacao");
  return novo;
}

/**
 * Define o semestre vigente de TODOS os cursos do CAP: ativa `ano/numero` em
 * cada curso (criando-o onde faltar) e desativa o anterior.
 */
export async function ativarSemestre(ano: number, numero: number) {
  const parsed = semestreSchema.safeParse({ ano, numero });
  if (!parsed.success) return;
  const usuario = await exigirUsuario("sigra");

  const cursos = await db.select({ id: tables.curso.id }).from(tables.curso);
  const novos = await db
    .insert(tables.semestre)
    .values(cursos.map((c) => ({ cursoId: c.id, ...parsed.data })))
    .onConflictDoNothing()
    .returning({ id: tables.semestre.id, cursoId: tables.semestre.cursoId });
  // Semestre criado aqui também nasce com as obrigatórias ofertadas.
  for (const n of novos) await ofertarObrigatorias(n.cursoId, n.id);

  await db.transaction(async (tx) => {
    for (const c of cursos) {
      await tx
        .update(tables.semestre)
        .set({ ativo: false })
        .where(and(eq(tables.semestre.cursoId, c.id), eq(tables.semestre.ativo, true)));
      await tx
        .update(tables.semestre)
        .set({ ativo: true })
        .where(
          and(
            eq(tables.semestre.cursoId, c.id),
            eq(tables.semestre.ano, parsed.data.ano),
            eq(tables.semestre.numero, parsed.data.numero),
          ),
        );
    }
    await registrarEvento(
      {
        acao: "semestre.ativado",
        entidade: "semestre",
        ator: usuario.nome,
        descricao: `Semestre ativado: ${parsed.data.ano}/${parsed.data.numero} (todos os cursos)`,
        dados: { ano: parsed.data.ano, numero: parsed.data.numero },
      },
      tx,
    );
  });

  // O que o app lê (ppc.vigente_*) passa a refletir a grade do novo semestre
  // vigente em cada curso — a própria ou a herdada; sem grade, mantém a atual.
  for (const c of cursos) {
    const [sem] = await db
      .select({ id: tables.semestre.id })
      .from(tables.semestre)
      .where(
        and(
          eq(tables.semestre.cursoId, c.id),
          eq(tables.semestre.ano, parsed.data.ano),
          eq(tables.semestre.numero, parsed.data.numero),
        ),
      );
    if (!sem) continue;
    const grade = await gradeEfetiva(c.id, sem.id);
    if (grade.fonte !== "legada") await aplicarGradeNoPpc(c.id, grade.anos);
  }
  revalidatePath("/graduacao");
  revalidatePath("/ofertas");
}

/**
 * Apaga um semestre letivo de TODOS os cursos (só admin). Recusa o semestre
 * vigente e qualquer semestre que já tenha ofertas ou solicitações — esses
 * dados não são apagados em cascata.
 */
export async function apagarSemestre(
  ano: number,
  numero: number,
): Promise<{ error?: string }> {
  const parsed = semestreSchema.safeParse({ ano, numero });
  if (!parsed.success) return { error: "semestre inválido" };
  const admin = await exigirUsuario("admin");

  const semestres = await db
    .select()
    .from(tables.semestre)
    .where(
      and(
        eq(tables.semestre.ano, parsed.data.ano),
        eq(tables.semestre.numero, parsed.data.numero),
      ),
    );
  if (semestres.length === 0) return { error: "semestre não encontrado" };
  if (semestres.some((s) => s.ativo)) {
    return { error: "o semestre vigente não pode ser apagado — defina outro como vigente antes" };
  }

  const ids = semestres.map((s) => s.id);
  const [{ ofertas }] = await db
    .select({ ofertas: count() })
    .from(tables.oferta)
    .where(inArray(tables.oferta.semestreId, ids));
  const [{ solicitacoes }] = await db
    .select({ solicitacoes: count() })
    .from(tables.solicitacao)
    .where(inArray(tables.solicitacao.semestreId, ids));
  if (ofertas > 0 || solicitacoes > 0) {
    return {
      error: `${parsed.data.ano}/${parsed.data.numero} tem ${ofertas} oferta(s) e ${solicitacoes} solicitação(ões) e não pode ser apagado`,
    };
  }

  // A grade "PPC por período" do semestre sai junto (cascata).
  await db.delete(tables.semestre).where(inArray(tables.semestre.id, ids));
  await registrarEvento({
    acao: "semestre.removido",
    entidade: "semestre",
    ator: admin.nome,
    descricao: `Semestre apagado: ${parsed.data.ano}/${parsed.data.numero} (todos os cursos)`,
    dados: { ano: parsed.data.ano, numero: parsed.data.numero },
  });
  revalidatePath("/graduacao");
  revalidatePath("/ofertas");
  return {};
}
