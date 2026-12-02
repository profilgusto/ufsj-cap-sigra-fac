import type {
  OptativaOutroCurso,
  StatusSolicitacao,
  TipoAnexo,
  TipoSolicitacao,
} from "@/db/schema";

// Este módulo é importado por client components: apenas constantes e helpers
// puros — nada de acesso a banco (ver lib/semestre.ts para semestreAtivo).

/** Domínio institucional exigido dos discentes. */
export const DOMINIO_ALUNO = "@aluno.ufsj.edu.br";

export const ROTULO_TIPO: Record<TipoSolicitacao, string> = {
  quebra_pre_requisito:
    "Inscrição em disciplina com quebra de pré-requisito ainda não cursado",
  inconsistencia_historico:
    "Inscrição em disciplina com quebra de pré-requisito já cursada com aprovação (inconsistência no histórico)",
  extrapolacao_carga_horaria:
    "Inscrição em disciplina com Extrapolação de Carga Horária",
  primeiro_periodo_vagas:
    "Inscrição em disciplina de primeiro período (vagas remanescentes das matrículas dos ingressantes)",
  optativa_outro_curso:
    "Inscrição em disciplina optativa ofertada em outro curso de engenharia do CAP",
  outro: "Outro",
};

/**
 * Texto de orientação exibido abaixo do select ao escolher cada tipo.
 * Suporta links inline no formato [rótulo](url). Edite aqui.
 * Deixe a string vazia para não exibir nada em um tipo.
 */
export const DESCRICAO_TIPO: Record<TipoSolicitacao, string> = {
  quebra_pre_requisito:
    "Selecione esta opção caso deseje se matricular em uma disciplina cujo pré-requisito você ainda não cursou com aprovação. O critério para quebra é: (i) o aluno deverá possuir, no mínimo, 3000 horas integralizadas; (ii) o discente precisa cursar duas disciplinas (dependentes uma da outra) para fins de conclusão do curso). Casos excepcionais podem ser considerados para avaliação mediante justificativa plausível. Veja mais sobre [neste link](https://www.ufsj.edu.br/cemec/inscricao_periodica.php)",
  inconsistencia_historico: "Selecione esta opção caso deseje se matricular em uma disciplina cujo pré-requisito você já cursou com aprovação, porém o SIGAA não o está reconhecendo e, portanto, bloqueando sua inscrição. Este caso tem normalmente acontecido quando a disciplina pré-requisito foi cursada no PPC 2010, porém a que deseja se matricular é uma do PPC 2023.",
  extrapolacao_carga_horaria: "Selecione esta opção caso deseje solicitar extrapolação de Carga Horária máxima do semestre para poder se inscrever em mais disciplinas. É importante demonstrar na justificativa e no histórico a disponibilidade de tempo e dedicação para conseguir lidar com muitas disciplinas simultaneamente.",
  primeiro_periodo_vagas: "Selecione esta opção caso deseje solicitar inscrição em uma disciplina de primeiro período. Estas turmas são reservadas aos calouros do curso e a matrícula de veteranos somente é permitida caso haja vagas remanescentes. A ordem de prioridade para preenchimento destas vagas é em função do discente mais antigo no curso para o mais novo.",
  optativa_outro_curso: "Selecione esta opção caso deseje solicitar inscrição em uma ou mais disciplinas optativas de outro curso de engenharia do CAP. É importante preencher, para cada disciplina, o nome do curso ofertante, o nome completo e correto da disciplina desejada e seu código de turma no SIGAA.",
  outro: "Selecione esta opção caso tenha alguma solicitação de inscrição periódica que não se encaixa nas opções anteriores. Seja objetivo e correto na sua escrita, justificando de forma plausível a sua requisição e escrevendo os nomes completos e códigos de turma das disciplinas almejadas.",
};

export const ROTULO_STATUS: Record<StatusSolicitacao, string> = {
  recebida: "Recebida",
  em_analise: "Em análise",
  atendida: "Deferida",
  parcialmente_atendida: "Parcialmente deferida",
  nao_atendida: "Indeferida",
};

/** Classes Tailwind dos badges de status (padrão COR_ENTIDADE da atividade). */
export const COR_STATUS: Record<StatusSolicitacao, string> = {
  recebida: "bg-rose-100 text-rose-800",
  em_analise: "bg-sky-100 text-sky-800",
  atendida: "bg-emerald-100 text-emerald-800",
  parcialmente_atendida: "bg-emerald-100 text-emerald-800",
  nao_atendida: "bg-emerald-100 text-emerald-800",
};

/** Status finais: exigem resposta e disparam o email de parecer. */
export const STATUS_FINAIS: StatusSolicitacao[] = [
  "atendida",
  "parcialmente_atendida",
  "nao_atendida",
];

/** Status em aberto: ainda não receberam parecer. */
export const STATUS_ABERTOS: StatusSolicitacao[] = ["recebida", "em_analise"];

/** Rótulos curtos dos tipos para a tabela de solicitações e seus filtros. */
export const TIPO_CURTO: Record<TipoSolicitacao, string> = {
  quebra_pre_requisito: "Quebra de pré-requisito",
  extrapolacao_carga_horaria: "Extrapolação de CH",
  primeiro_periodo_vagas: "1º período (vagas)",
  inconsistencia_historico: "Inconsistência no histórico",
  optativa_outro_curso: "Optativa de outro curso",
  outro: "Outro",
};

export const TODOS_STATUS = Object.keys(ROTULO_STATUS) as StatusSolicitacao[];
export const TODOS_TIPOS = Object.keys(TIPO_CURTO) as TipoSolicitacao[];

/** Rótulo curto do tipo de uma solicitação, expandindo "Outro: <descrição>". */
export function tipoLabel(s: {
  tipo: TipoSolicitacao;
  tipoOutro: string | null;
}): string {
  return s.tipo === "outro" && s.tipoOutro
    ? `Outro: ${s.tipoOutro}`
    : TIPO_CURTO[s.tipo];
}

/**
 * Seleção de valores de um filtro multi-escolha (OR dentro da categoria):
 * `undefined` = todos (sem filtro aplicado); array = subconjunto marcado
 * (array vazio = nenhum valor marcado, portanto nenhum resultado bate).
 */
export type Selecao<T extends string> = T[] | undefined;

/** Lê a seleção a partir do valor bruto do parâmetro de URL (lista separada por vírgula). */
export function parseSelecao<T extends string>(
  bruto: string | undefined,
  validos: readonly T[],
): Selecao<T> {
  if (bruto === undefined) return undefined;
  if (bruto === "") return [];
  const marcados = new Set(bruto.split(","));
  return validos.filter((v) => marcados.has(v));
}

/** Serializa a seleção de volta para o valor do parâmetro de URL (undefined = omitir o parâmetro). */
export function serializeSelecao<T extends string>(
  selecao: Selecao<T>,
): string | undefined {
  return selecao === undefined ? undefined : selecao.join(",");
}

/**
 * Recupera os nomes individuais de um campo de disciplinas juntado por " e "
 * (mesmo `joinWith` do ChipSelect do formulário). Heurística simples: não há
 * como desambiguar com certeza um "e" que faça parte do próprio nome de uma
 * disciplina (ex.: "Cálculo Diferencial e Integral I") — usada apenas como
 * último recurso, quando não há catálogo disponível para `casarComCatalogo`.
 */
export function separarDisciplinas(bruto: string | null): string[] {
  if (!bruto) return [];
  return bruto
    .split(" e ")
    .map((d) => d.trim())
    .filter(Boolean);
}

function escaparRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Extrai, de um texto livre, os itens de um catálogo conhecido que nele
 * aparecem. O catálogo precisa vir ordenado do item mais longo para o mais
 * curto (mais específico primeiro): resolve a ambiguidade de textos onde os
 * itens foram concatenados com um separador (" e ") que também ocorre DENTRO
 * de alguns dos próprios itens (ex.: "Cálculo Diferencial e Integral I").
 * Cada trecho casado é consumido para não gerar correspondências parciais.
 * Usado tanto para pré-requisitos do PPC (lib/disciplinas-opcoes.ts) quanto
 * para reconstruir `disciplinasMatricula` legado (`disciplinasMatriculaEstruturadas`).
 */
export function casarComCatalogo(
  texto: string | null,
  catalogoDesc: readonly string[],
): string[] {
  const t = texto?.trim();
  if (!t) return [];
  let restante = ` ${t} `;
  const achados: { nome: string; pos: number }[] = [];
  for (const nome of catalogoDesc) {
    const re = new RegExp(
      `(^|[^\\p{L}\\p{N}])(${escaparRegex(nome)})(?=[^\\p{L}\\p{N}]|$)`,
      "u",
    );
    const m = re.exec(restante);
    if (!m) continue;
    achados.push({ nome, pos: m.index });
    restante =
      restante.slice(0, m.index + m[1].length) +
      " ".repeat(nome.length) +
      restante.slice(m.index + m[1].length + nome.length);
  }
  return achados.sort((a, b) => a.pos - b.pos).map((a) => a.nome);
}

/**
 * Componentes de `disciplinasMatricula` como array. Usa o array estruturado
 * (`disciplinasMatriculaSelecao`, gravado a partir desta migração) quando
 * disponível. Sem ele (solicitações legadas), casa o texto contra o catálogo
 * real de disciplinas (`catalogo`, ver `listarCatalogoDisciplinas`) quando
 * fornecido — evita o erro do split ingênuo em nomes com " e "; sem catálogo,
 * cai para esse split heurístico (`separarDisciplinas`) como último recurso.
 */
export function disciplinasMatriculaEstruturadas(
  s: {
    disciplinasMatricula: string | null;
    disciplinasMatriculaSelecao: string[] | null;
  },
  catalogo?: readonly string[],
): string[] {
  if (s.disciplinasMatriculaSelecao && s.disciplinasMatriculaSelecao.length > 0)
    return s.disciplinasMatriculaSelecao;
  if (catalogo && catalogo.length > 0) {
    const casados = casarComCatalogo(s.disciplinasMatricula, catalogo);
    if (casados.length > 0) return casados;
  }
  return separarDisciplinas(s.disciplinasMatricula);
}

/** Sufixo de currículo dos rótulos do catálogo ("Cálculo I — PPC 2023"). */
const SUFIXO_PPC = /\s*[—–]\s*PPC\s*\d{4}\s*$/u;

/**
 * Componentes de `disciplinaQuebra` como array. O formulário grava os
 * pré-requisitos marcados juntados por " e " e SEM o sufixo de currículo, então
 * o casamento usa os nomes do catálogo sem "— PPC ####" (do mais longo para o
 * mais curto, como exige `casarComCatalogo`); sem catálogo, cai para o split
 * heurístico (`separarDisciplinas`).
 */
export function disciplinasQuebraEstruturadas(
  disciplinaQuebra: string | null,
  catalogo?: readonly string[],
): string[] {
  if (catalogo && catalogo.length > 0) {
    const nomes = [
      ...new Set(catalogo.map((c) => c.replace(SUFIXO_PPC, ""))),
    ].sort((a, b) => b.length - a.length);
    const casados = casarComCatalogo(disciplinaQuebra, nomes);
    if (casados.length > 0) return casados;
  }
  return separarDisciplinas(disciplinaQuebra);
}

/**
 * Nome da disciplina no formato do SIGAA, para colar na busca de lá: sem os
 * sufixos do rótulo ("— PPC 2023", "— CÓDIGO", "(Curso)" das optativas), sem
 * acentos e em caixa alta — "Cálculo Diferencial e Integral I" vira
 * "CALCULO DIFERENCIAL E INTEGRAL I". O travessão só aparece como separador de
 * sufixo (nomes usam hífen, como em "Físico-Química").
 */
export function nomeDisciplinaParaCopia(rotulo: string): string {
  return rotulo
    .replace(/\s*[—–]\s.*$/u, "")
    .replace(/\s*\([^()]*\)\s*$/u, "")
    .trim()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toUpperCase();
}

function formatarOptativa(op: {
  nome: string;
  codigo: string;
  curso: string;
}): string {
  return `${op.nome}${op.codigo ? ` — ${op.codigo}` : ""}${op.curso ? ` (${op.curso})` : ""}`;
}

/**
 * Rótulos legíveis da(s) optativa(s) de outro curso desta solicitação (lista
 * vazia se o tipo não se aplica). Lê `optativas` (múltiplas, atual) e cai
 * para os campos legados (uma optativa) em solicitações antigas.
 */
export function rotulosOptativas(s: {
  optativas: OptativaOutroCurso[] | null;
  optativaNome: string | null;
  optativaCodigo: string | null;
  optativaCurso: string | null;
}): string[] {
  if (s.optativas && s.optativas.length > 0)
    return s.optativas.map(formatarOptativa);
  if (!s.optativaNome) return [];
  return [
    formatarOptativa({
      nome: s.optativaNome,
      codigo: s.optativaCodigo ?? "",
      curso: s.optativaCurso ?? "",
    }),
  ];
}

/**
 * Disciplinas de uma solicitação que podem receber a confirmação de
 * matrícula efetiva pela coordenação: as de `disciplinasMatricula` (tipos com
 * ChipSelect múltiplo) e a(s) optativa(s) de outro curso. Usado tanto para
 * validar o toggle quanto para montar a lista incluída no email de parecer.
 */
export function disciplinasConfirmaveis(
  s: {
    disciplinasMatricula: string | null;
    disciplinasMatriculaSelecao: string[] | null;
    optativas: OptativaOutroCurso[] | null;
    optativaNome: string | null;
    optativaCodigo: string | null;
    optativaCurso: string | null;
  },
  catalogo?: readonly string[],
): string[] {
  return [...disciplinasMatriculaEstruturadas(s, catalogo), ...rotulosOptativas(s)];
}

/**
 * Tipos em que o print da negativa/erro do SIGAA é opcional. Na optativa de
 * outro curso e em "Outro" a solicitação nem sempre nasce de uma tentativa de
 * inscrição negada no SIGAA — sem tentativa não há print a apresentar. Nos
 * demais tipos o print continua obrigatório (é a evidência do bloqueio).
 */
export const NEGATIVA_OPCIONAL: TipoSolicitacao[] = [
  "optativa_outro_curso",
  "outro",
];

export const MAX_ANEXO_BYTES = 10 * 1024 * 1024; // 10 MB por arquivo

export const ROTULO_ANEXO: Record<TipoAnexo, string> = {
  historico: "Histórico Escolar",
  negativa_sigaa: "Print da negativa/erro do SIGAA",
  adicional: "Documento adicional",
};

/** Content types aceitos por tipo de anexo. */
export const TIPOS_ACEITOS_ANEXO: Record<TipoAnexo, string[]> = {
  historico: ["application/pdf"],
  negativa_sigaa: ["application/pdf", "image/png", "image/jpeg"],
  adicional: ["application/pdf", "image/png", "image/jpeg"],
};

/**
 * Protocolo legível e não sequencial (evita enumeração), ex.: "INSC-2026.1-A7K2M".
 * Alfabeto sem 0/O/1/I para facilitar leitura em voz alta.
 */
export function gerarProtocolo(ano: number, numero: number): string {
  const alfabeto = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let sufixo = "";
  for (const byte of crypto.getRandomValues(new Uint8Array(5))) {
    sufixo += alfabeto[byte % alfabeto.length];
  }
  return `INSC-${ano}.${numero}-${sufixo}`;
}
