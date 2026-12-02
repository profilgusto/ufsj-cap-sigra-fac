import { eq, inArray } from "drizzle-orm";
import { db, tables } from "@/db";
import type { ItemEquivalencia } from "@/app/disciplinas/equivalencias";
import type { ConjuntoDisciplinas } from "@/app/disciplinas/disciplinas-quick-info";

/**
 * Dados que alimentam a caixa de "informações rápidas" das disciplinas
 * (`QuickInfoProvider`) fora da página /disciplinas — onde as disciplinas
 * aparecem apenas como rótulos de texto (solicitações de inscrição, por
 * exemplo) e não há a estrutura curricular carregada.
 */
export type InfoDisciplinasCurso = {
  /** Um conjunto por PPC do curso: os requisitos são resolvidos dentro de cada um. */
  conjuntos: ConjuntoDisciplinas[];
  /** id da disciplina → equivalentes no outro currículo. */
  equivalentesPorId: Record<string, ItemEquivalencia[]>;
};

/**
 * Carrega todas as disciplinas do curso, agrupadas por PPC, com o mapa de
 * equivalências entre os currículos. Não filtra pela estrutura curricular
 * vigente: uma solicitação pode citar disciplina de qualquer PPC.
 */
export async function carregarInfoDisciplinas(
  cursoId: string,
): Promise<InfoDisciplinasCurso> {
  const ppcs = await db
    .select()
    .from(tables.ppc)
    .where(eq(tables.ppc.cursoId, cursoId));
  if (ppcs.length === 0) return { conjuntos: [], equivalentesPorId: {} };

  const disciplinas = await db
    .select()
    .from(tables.disciplina)
    .where(
      inArray(
        tables.disciplina.ppcId,
        ppcs.map((p) => p.id),
      ),
    );

  const porPpc = new Map<string, ConjuntoDisciplinas>(
    ppcs.map((p) => [p.id, { disciplinas: [], anoPpc: p.ano }]),
  );
  for (const d of disciplinas) {
    porPpc.get(d.ppcId)?.disciplinas.push({
      id: d.id,
      componenteCurricular: d.componenteCurricular,
      periodo: d.periodo,
      chTotal: d.chTotal,
      chTeorica: d.chTeorica,
      chPratica: d.chPratica,
      unidadeAcademica: d.unidadeAcademica,
      natureza: d.natureza,
      preRequisito: d.preRequisito,
      correquisito: d.correquisito,
    });
  }

  // Pares de equivalência restritos às disciplinas do curso (a tabela é global).
  const porId = new Map(disciplinas.map((d) => [d.id, d]));
  const equivalentesPorId: Record<string, ItemEquivalencia[]> = {};
  const ligar = (de: string, para: string) => {
    const alvo = porId.get(para);
    if (!alvo || !porId.has(de)) return;
    (equivalentesPorId[de] ??= []).push({
      id: alvo.id,
      nome: alvo.componenteCurricular,
      ch: alvo.chTotal,
    });
  };
  for (const p of await db.select().from(tables.disciplinaEquivalencia)) {
    ligar(p.disciplinaAId, p.disciplinaBId);
    ligar(p.disciplinaBId, p.disciplinaAId);
  }

  return { conjuntos: [...porPpc.values()], equivalentesPorId };
}
