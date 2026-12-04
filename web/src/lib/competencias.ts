/**
 * "Competências e Habilidades": seção do plano de ensino (entre Objetivos e
 * Conteúdo Programático) exclusiva de alguns cursos. A decisão é sempre tomada
 * no servidor, pela sigla do curso lida do banco — nunca por dado do cliente.
 */
const CURSOS_COM_COMPETENCIAS = new Set(["civil"]);

export function cursoUsaCompetencias(sigla: string): boolean {
  return CURSOS_COM_COMPETENCIAS.has(sigla);
}
