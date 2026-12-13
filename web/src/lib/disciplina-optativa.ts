/** Valor gravado em `disciplina.periodo` para toda disciplina optativa. */
export const PERIODO_OPTATIVA = "-";

/**
 * Período a gravar: optativas não têm período, então ficam sempre com "-"
 * (as obrigatórias mantêm o período informado).
 */
export function periodoDaDisciplina(natureza: string, periodo: string): string {
  return natureza === "Optativa" ? PERIODO_OPTATIVA : periodo;
}

/**
 * Optativa = disciplina fora da grade de períodos numerados (o `periodo` das
 * obrigatórias começa com dígito, ex.: "1º"). Mesmo critério do mapa.
 * Sem dependências de servidor: usável em componentes de cliente.
 */
export function ehDisciplinaOptativa(periodo: string): boolean {
  return !/^\d/.test(periodo);
}
