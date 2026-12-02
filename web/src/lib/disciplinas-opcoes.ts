import { asc, eq } from "drizzle-orm";
import { db, tables } from "@/db";
import { casarComCatalogo } from "@/lib/solicitacoes";

/**
 * Opção de disciplina para o campo de busca (chip-select) do formulário de
 * solicitação. `value` (o que é gravado/enviado) inclui o PPC para desambiguar
 * homônimas entre currículos; `label` é o nome exibido e `hint` mostra o PPC em
 * fonte esmaecida na lista.
 */
export type DisciplinaOpcao = {
  value: string;
  label: string;
  hint: string;
  /** Disciplina de 1º período — usada para restringir vagas remanescentes. */
  primeiroPeriodo: boolean;
  /** Pré-requisitos (nomes de componentes) extraídos do texto do PPC. */
  preRequisitos: string[];
};

/**
 * Extrai os nomes de pré-requisitos de um campo de texto livre do PPC. Os
 * separadores (" e ", ";", "/", ",") também ocorrem DENTRO dos nomes (ex.:
 * "Cálculo Diferencial e Integral I"), então split ingênuo falha — casa o
 * texto contra o catálogo de nomes reais (`casarComCatalogo`).
 */
function extrairPreRequisitos(texto: string, catalogoDesc: string[]): string[] {
  const t = texto?.trim();
  if (!t || /^não há$/i.test(t)) return [];
  return casarComCatalogo(t, catalogoDesc);
}

/**
 * Estrutura curricular vigente, orientada pelos dados do PPC
 * (`ppc.vigenteDe`/`vigenteAte`, ambos inclusivos): a disciplina é vigente
 * quando seu período numérico cai na faixa do seu PPC, ou quando a faixa é
 * NULL (o PPC rege todos os períodos). Disciplinas sem período numérico
 * (optativas, atividades) são sempre mantidas.
 */
function disciplinaVigente(
  periodo: string,
  vigenteDe: number | null,
  vigenteAte: number | null,
): boolean {
  const p = Number.parseInt(periodo, 10); // "1º" → 1; "-"/"Optativa" → NaN
  if (Number.isNaN(p)) return true;
  if (vigenteDe !== null && p < vigenteDe) return false;
  if (vigenteAte !== null && p > vigenteAte) return false;
  return true;
}

/**
 * Lista as disciplinas ofertáveis do curso como opções de busca, respeitando
 * a estrutura curricular vigente de cada PPC do curso.
 */
export async function listarDisciplinasOpcoes(
  cursoId: string,
): Promise<DisciplinaOpcao[]> {
  const rows = await db
    .select({
      componente: tables.disciplina.componenteCurricular,
      periodo: tables.disciplina.periodo,
      curriculo: tables.disciplina.curriculo,
      preRequisito: tables.disciplina.preRequisito,
      vigenteDe: tables.ppc.vigenteDe,
      vigenteAte: tables.ppc.vigenteAte,
    })
    .from(tables.disciplina)
    .innerJoin(tables.ppc, eq(tables.disciplina.ppcId, tables.ppc.id))
    .where(eq(tables.ppc.cursoId, cursoId))
    .orderBy(asc(tables.disciplina.componenteCurricular));

  // Catálogo de nomes (todos os PPCs do curso), do mais longo para o mais
  // curto, para a extração dos pré-requisitos — um pré-requisito pode citar
  // componente de período fora da lista vigente.
  const catalogoDesc = [...new Set(rows.map((r) => r.componente))].sort(
    (a, b) => b.length - a.length,
  );

  const opcoes: DisciplinaOpcao[] = [];
  const vistos = new Set<string>();
  for (const r of rows) {
    if (!disciplinaVigente(r.periodo, r.vigenteDe, r.vigenteAte)) continue;
    const value = `${r.componente} — PPC ${r.curriculo}`;
    if (vistos.has(value)) continue;
    vistos.add(value);
    opcoes.push({
      value,
      label: r.componente,
      hint: `PPC ${r.curriculo}`,
      primeiroPeriodo: r.periodo === "1º",
      preRequisitos: extrairPreRequisitos(r.preRequisito, catalogoDesc),
    });
  }
  return opcoes;
}

/**
 * Catálogo de valores (componente + PPC, mesmo formato do `value` do
 * ChipSelect) de TODAS as disciplinas do curso, do mais longo para o mais
 * curto — para casar texto livre legado de `disciplinasMatricula` contra os
 * componentes reais (ver `disciplinasMatriculaEstruturadas` em
 * lib/solicitacoes.ts). Ao contrário de `listarDisciplinasOpcoes`, não filtra
 * pela estrutura curricular vigente: solicitações antigas podem referenciar
 * qualquer PPC.
 */
export async function listarCatalogoDisciplinas(
  cursoId: string,
): Promise<string[]> {
  const rows = await db
    .select({
      componente: tables.disciplina.componenteCurricular,
      curriculo: tables.disciplina.curriculo,
    })
    .from(tables.disciplina)
    .innerJoin(tables.ppc, eq(tables.disciplina.ppcId, tables.ppc.id))
    .where(eq(tables.ppc.cursoId, cursoId));
  return [...new Set(rows.map((r) => `${r.componente} — PPC ${r.curriculo}`))].sort(
    (a, b) => b.length - a.length,
  );
}
