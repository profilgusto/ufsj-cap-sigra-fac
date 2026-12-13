/**
 * "Competências e Habilidades": seção do plano de ensino (entre Objetivos e
 * Conteúdo Programático) exclusiva de alguns cursos. A decisão é sempre tomada
 * no servidor, pela sigla do curso lida do banco — nunca por dado do cliente.
 */
const CURSOS_COM_COMPETENCIAS = new Set(["civil"]);

export function cursoUsaCompetencias(sigla: string): boolean {
  return CURSOS_COM_COMPETENCIAS.has(sigla);
}

/**
 * Competências de cada PPC de Engenharia Civil, transcritas do PDF (numeração
 * romana). 2023: Quadro 1 (Res. CNE/CES 2/2019). 2018: lista de competências e
 * habilidades gerais do Perfil do Egresso (no PDF é uma lista de marcadores; a
 * numeração romana aqui é só para seleção).
 */
const ROMANOS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

function numerar(textos: string[]): string[] {
  return textos.map((t, i) => `${ROMANOS[i]} - ${t}`);
}

const COMPETENCIAS_CIVIL: Record<string, string[]> = {
  "2023": numerar([
    "Formular e conceber soluções de engenharia, de forma profissional, ética e empática, compreendendo o impacto dessas soluções e seu contexto",
    "Analisar e compreender os fenômenos físicos e químicos por meio de modelos e experimentos",
    "Conceber, projetar e analisar soluções de engenharia, demonstrando capacidade de trabalho colaborativo e da aplicação de métodos de engenharia",
    "Implantar, supervisionar e controlar as soluções de Engenharia",
    "Comunicar adequadamente de forma profissional, íntegra e compreensiva",
    "Trabalhar e liderar equipes multidisciplinares",
    "Conhecer e aplicar com ética a legislação e os atos normativos no âmbito do exercício da profissão",
    "Aprender e atualizar-se de forma contínua",
    "Avaliar perspectivas históricas e questões Contemporâneas (Sustentabilidade e Globalização)",
    "Incentivar a pesquisa científica, extensão e tecnologia",
  ]),
  "2018": numerar([
    "Aplicar os conhecimentos tradicionais da matemática, da química e das ciências físicas, aliados às técnicas e ferramentas modernas, para o desempenho das atribuições profissionais da Engenharia Civil",
    "Projetar e conduzir experimentos, assim como analisar e interpretar resultados",
    "Projetar sistemas, componentes e processos que os constituem, bem como outras atividades pertinentes de sua profissão",
    "Atuar em equipes multidisciplinares",
    "Diagnosticar e apresentar soluções aos problemas de engenharia",
    "Compreender a ética e a responsabilidade profissional",
    "Comunicar-se efetivamente em suas diversas formas",
    "Entender o impacto das soluções da engenharia nos contextos socioeconômico e ambiental",
    "Engajar-se no processo de aprendizagem permanente",
  ]),
};

/** Competências do PPC (pelo ano/currículo da disciplina); vazio se não houver. */
export function competenciasDoPpc(sigla: string, curriculo: string): string[] {
  if (sigla !== "civil") return [];
  return COMPETENCIAS_CIVIL[curriculo] ?? [];
}
