/**
 * Grade "PPC por período" — parte pura (sem banco), compartilhada entre servidor
 * e cliente. Ver lib/ppc-grade-db.ts para a leitura/gravação por semestre.
 */

/**
 * Vigência de um PPC que ainda não rege nenhum período: `vigenteDe = vigenteAte
 * = 99` exclui todos os períodos numéricos, ao contrário de NULL (vale para
 * todos).
 */
export const PPC_SEM_PERIODOS = 99;

export type PpcVigencia = {
  ano: number;
  vigenteDe: number | null;
  vigenteAte: number | null;
};

/**
 * Grade deduzida da vigência única de cada PPC (`ppc.vigente_de/ate`): o PPC
 * que cobre o período; sem cobertura (ou vigência NULL), o mais recente. Usada
 * para semestres sem nenhuma grade gravada. Sem PPCs, devolve zeros.
 */
export function gradeDaVigencia(periodos: number, ppcs: PpcVigencia[]): number[] {
  const maisRecente = Math.max(0, ...ppcs.map((p) => p.ano));
  // Mais recente primeiro: se vários cobrem o período (ex.: vigência NULL), vale o mais novo.
  const porRecencia = [...ppcs].sort((a, b) => b.ano - a.ano);
  return Array.from({ length: periodos }, (_, i) => {
    const p = i + 1;
    for (const ppc of porRecencia) {
      if (ppc.vigenteDe !== null && p < ppc.vigenteDe) continue;
      if (ppc.vigenteAte !== null && p > ppc.vigenteAte) continue;
      return ppc.ano;
    }
    return maisRecente;
  });
}

/**
 * Faixa contígua de períodos de cada PPC presente na grade (ano → de/até,
 * 1-based inclusivos). Pressupõe a grade contígua: um bloco por PPC.
 */
export function faixasPorPpc(anos: number[]): Map<number, { de: number; ate: number }> {
  const faixas = new Map<number, { de: number; ate: number }>();
  anos.forEach((ano, i) => {
    const f = faixas.get(ano);
    if (f) f.ate = i + 1;
    else faixas.set(ano, { de: i + 1, ate: i + 1 });
  });
  return faixas;
}

/**
 * A disciplina (de período `periodo`, texto como "9º") do PPC `ppcAno` está na
 * grade do semestre? Só as obrigatórias de período numérico são filtradas: a
 * grade diz qual PPC rege cada período; optativas e atividades (sem período
 * numérico) valem sempre.
 */
export function disciplinaNaGrade(
  periodo: string,
  ppcAno: number,
  anos: number[],
): boolean {
  const p = Number.parseInt(periodo, 10);
  if (Number.isNaN(p) || p < 1 || p > anos.length) return true;
  return anos[p - 1] === ppcAno;
}

/**
 * Grade do semestre seguinte, a partir da do anterior: quando há dois PPCs ou
 * mais, o PPC da esquerda (o mais novo, que começa no 1º período) "empurra" o
 * da direita um período — cada fronteira entre PPCs avança um período, e um PPC
 * que fica sem períodos deixa de constar. Com um PPC só, a grade se mantém.
 * Ex.: PPC 2023 em 1–8 e PPC 2010 em 9–10 → PPC 2023 em 1–9 e PPC 2010 em 10.
 */
export function avancarGrade(anos: number[]): number[] {
  const n = anos.length;
  const faixas: { ano: number; ate: number }[] = [];
  anos.forEach((ano, i) => {
    const ultima = faixas[faixas.length - 1];
    if (ultima && ultima.ano === ano) ultima.ate = i + 1;
    else faixas.push({ ano, ate: i + 1 });
  });
  if (faixas.length < 2) return [...anos];

  // Última posição de cada PPC (menos o último) avança uma casa.
  const cortes = faixas.slice(0, -1).map((f) => Math.min(n, f.ate + 1));
  return anos.map((_, i) => {
    const p = i + 1;
    const idx = cortes.findIndex((corte) => p <= corte);
    return (idx === -1 ? faixas[faixas.length - 1] : faixas[idx]).ano;
  });
}
