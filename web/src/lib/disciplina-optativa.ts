/**
 * Optativa = disciplina fora da grade de períodos numerados (o `periodo` das
 * obrigatórias começa com dígito, ex.: "1º"). Mesmo critério do mapa.
 * Sem dependências de servidor: usável em componentes de cliente.
 */
export function ehDisciplinaOptativa(periodo: string): boolean {
  return !/^\d/.test(periodo);
}
