import { and, eq, inArray } from "drizzle-orm";
import { db, tables } from "@/db";
import {
  disciplinaNaGrade,
  faixasPorPpc,
  gradeDaVigencia,
  PPC_SEM_PERIODOS,
} from "@/lib/ppc-grade";

export type GradeEfetiva = {
  /** Ano do PPC que rege cada período (índice 0 = 1º período). */
  anos: number[];
  /**
   * De onde veio: "propria" (gravada neste semestre), "herdada" (de um semestre
   * anterior, em `origem`) ou "legada" (vigência única atual de cada PPC).
   */
  fonte: "propria" | "herdada" | "legada";
  origem: string | null;
};

/** Grade do semestre: a própria; senão a do semestre anterior mais recente que tenha; senão a legada. */
export async function gradeEfetiva(
  cursoId: string,
  semestreId: string,
): Promise<GradeEfetiva> {
  const [curso] = await db.select().from(tables.curso).where(eq(tables.curso.id, cursoId));
  const ppcs = await db.select().from(tables.ppc).where(eq(tables.ppc.cursoId, cursoId));
  const anoPorId = new Map(ppcs.map((p) => [p.id, p.ano]));
  const legada = gradeDaVigencia(curso?.periodos ?? 10, ppcs);

  const semestres = await db
    .select()
    .from(tables.semestre)
    .where(eq(tables.semestre.cursoId, cursoId));
  const alvo = semestres.find((s) => s.id === semestreId);
  if (!alvo) return { anos: legada, fonte: "legada", origem: null };

  const linhas = await db
    .select()
    .from(tables.semestrePpc)
    .where(
      inArray(
        tables.semestrePpc.semestreId,
        semestres.map((s) => s.id),
      ),
    );
  const porSemestre = new Map<string, typeof linhas>();
  for (const l of linhas) {
    porSemestre.set(l.semestreId, [...(porSemestre.get(l.semestreId) ?? []), l]);
  }

  // O próprio semestre; senão o anterior (por ano/número) mais recente com grade.
  const anteriores = semestres
    .filter(
      (s) =>
        s.ano < alvo.ano || (s.ano === alvo.ano && s.numero < alvo.numero),
    )
    .sort((a, b) => b.ano - a.ano || b.numero - a.numero);
  const fonteSemestre = porSemestre.has(alvo.id)
    ? alvo
    : anteriores.find((s) => porSemestre.has(s.id));
  if (!fonteSemestre) return { anos: legada, fonte: "legada", origem: null };

  const porPeriodo = new Map(
    (porSemestre.get(fonteSemestre.id) ?? []).map((l) => [l.periodo, anoPorId.get(l.ppcId)]),
  );
  // Período sem linha (ex.: PPC removido): cai na grade legada.
  const anos = legada.map((l, i) => porPeriodo.get(i + 1) ?? l);
  const propria = fonteSemestre.id === alvo.id;
  return {
    anos,
    fonte: propria ? "propria" : "herdada",
    origem: propria ? null : `${fonteSemestre.ano}/${fonteSemestre.numero}`,
  };
}

/**
 * Espelha a grade em `ppc.vigente_de/ate` — o que o restante do app lê (ex.:
 * disciplinas ofertáveis). PPC sem período fica com `PPC_SEM_PERIODOS`.
 */
export async function aplicarGradeNoPpc(cursoId: string, anos: number[]): Promise<void> {
  const ppcs = await db.select().from(tables.ppc).where(eq(tables.ppc.cursoId, cursoId));
  const faixas = faixasPorPpc(anos);
  for (const p of ppcs) {
    const f = faixas.get(p.ano);
    await db
      .update(tables.ppc)
      .set({
        vigenteDe: f ? f.de : PPC_SEM_PERIODOS,
        vigenteAte: f ? f.ate : PPC_SEM_PERIODOS,
      })
      .where(and(eq(tables.ppc.id, p.id)));
  }
}

/** Grava a grade própria do semestre (substitui a anterior). */
export async function gravarGrade(
  cursoId: string,
  semestreId: string,
  anos: number[],
): Promise<void> {
  const ppcs = await db.select().from(tables.ppc).where(eq(tables.ppc.cursoId, cursoId));
  const idPorAno = new Map(ppcs.map((p) => [p.ano, p.id]));
  await db.transaction(async (tx) => {
    await tx.delete(tables.semestrePpc).where(eq(tables.semestrePpc.semestreId, semestreId));
    await tx.insert(tables.semestrePpc).values(
      anos.map((ano, i) => ({
        semestreId,
        periodo: i + 1,
        ppcId: idPorAno.get(ano)!,
      })),
    );
  });
}

/**
 * Oferta, por padrão, as disciplinas do curso no semestre recém-criado:
 * - obrigatórias: as do PPC que a grade "PPC por período" define para o período
 *   de cada uma (a mesma regra de `disciplinaNaGrade`);
 * - optativas: herdam o status do semestre anterior do curso (ofertada lá,
 *   ofertada aqui; sem semestre anterior, nenhuma).
 * Idempotente: não duplica nem altera ofertas existentes. Devolve quantas
 * ofertas criou.
 */
export async function ofertarObrigatorias(
  cursoId: string,
  semestreId: string,
): Promise<number> {
  const grade = await gradeEfetiva(cursoId, semestreId);
  const candidatas = await db
    .select({
      id: tables.disciplina.id,
      periodo: tables.disciplina.periodo,
      natureza: tables.disciplina.natureza,
      ppcAno: tables.ppc.ano,
    })
    .from(tables.disciplina)
    .innerJoin(tables.ppc, eq(tables.disciplina.ppcId, tables.ppc.id))
    .where(eq(tables.ppc.cursoId, cursoId));
  const ehObrigatoria = (natureza: string) => /^obrigat/i.test(natureza);
  const ids = new Set(
    candidatas
      .filter(
        (d) =>
          ehObrigatoria(d.natureza) &&
          disciplinaNaGrade(d.periodo, d.ppcAno, grade.anos),
      )
      .map((d) => d.id),
  );

  // Optativas: o que estava ofertado no semestre imediatamente anterior.
  const semestres = await db
    .select()
    .from(tables.semestre)
    .where(eq(tables.semestre.cursoId, cursoId));
  const atual = semestres.find((s) => s.id === semestreId);
  const anterior = atual
    ? semestres
        .filter(
          (s) =>
            s.ano < atual.ano ||
            (s.ano === atual.ano && s.numero < atual.numero),
        )
        .sort((a, b) => b.ano - a.ano || b.numero - a.numero)[0]
    : undefined;
  if (anterior) {
    const optativas = new Set(
      candidatas.filter((d) => !ehObrigatoria(d.natureza)).map((d) => d.id),
    );
    const ofertadas = await db
      .select({ disciplinaId: tables.oferta.disciplinaId })
      .from(tables.oferta)
      .where(eq(tables.oferta.semestreId, anterior.id));
    for (const o of ofertadas) {
      if (optativas.has(o.disciplinaId)) ids.add(o.disciplinaId);
    }
  }

  // Sem unique em (disciplina, semestre) — uma disciplina pode ter várias
  // turmas —, a idempotência é daqui: quem já tem oferta no semestre fica de fora.
  const jaOfertadas = await db
    .select({ disciplinaId: tables.oferta.disciplinaId })
    .from(tables.oferta)
    .where(eq(tables.oferta.semestreId, semestreId));
  for (const o of jaOfertadas) ids.delete(o.disciplinaId);

  if (ids.size === 0) return 0;
  const criadas = await db
    .insert(tables.oferta)
    .values([...ids].map((disciplinaId) => ({ disciplinaId, semestreId })))
    .returning({ id: tables.oferta.id });
  return criadas.length;
}
