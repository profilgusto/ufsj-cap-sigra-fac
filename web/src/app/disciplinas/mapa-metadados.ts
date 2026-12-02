/**
 * Metadados do mapa curricular (diagrama do PPC): grupo temático e tipo de
 * formação (BA = Básica, PR = Profissionalizante, ES = Específica) de cada
 * disciplina. Esses dados NÃO constam do ementário importado — vêm do
 * diagrama "Estrutura Curricular" do PPC — por isso vivem neste mapeamento
 * estático, chaveado pelo nome do componente curricular.
 */

export type GrupoId =
  // Núcleo comum a vários cursos
  | "matematica"
  | "quimica"
  | "fisica"
  | "humanidades"
  | "integradora"
  | "optativas"
  // Mecatrônica (e afins)
  | "modelagem"
  | "eletronica"
  | "eletrica"
  | "automacao"
  | "mecanica"
  | "computacao"
  // Computação e IA
  | "ia"
  // Telecomunicações
  | "comunicacoes"
  | "eletromagnetismo"
  | "sinais"
  // Civil
  | "estruturas"
  | "geotecnia"
  | "hidraulica"
  | "transportes"
  | "construcao"
  // Química e Bioprocessos
  | "processos"
  | "biotec"
  | "ambiental"
  | "outros";

export type TipoFormacao = "BA" | "PR" | "ES";

export const GRUPOS: Record<GrupoId, { rotulo: string; cor: string }> = {
  matematica: { rotulo: "Matemática", cor: "#f9b234" },
  quimica: { rotulo: "Química", cor: "#f2c4ec" },
  fisica: { rotulo: "Física", cor: "#c9c9c9" },
  modelagem: { rotulo: "Modelagem, Controle e Aplicações", cor: "#c5d9a1" },
  eletronica: { rotulo: "Eletrônica e Aplicações", cor: "#9dc3e6" },
  eletrica: { rotulo: "Elétrica e Aplicações", cor: "#e3b6ae" },
  automacao: { rotulo: "Automação e Aplicações", cor: "#c98d51" },
  mecanica: { rotulo: "Mecânica e Aplicações", cor: "#92d050" },
  computacao: { rotulo: "Computação e Aplicações", cor: "#f5f34f" },
  humanidades: { rotulo: "Humanidades e Expressão Gráfica", cor: "#c79ee0" },
  integradora: { rotulo: "TCC, Estágio e Integração Curricular", cor: "#8c8c8c" },
  optativas: { rotulo: "Optativas (tópicos gerais)", cor: "#dcd6c8" },
  ia: { rotulo: "Inteligência Artificial e Dados", cor: "#ff8a65" },
  comunicacoes: { rotulo: "Comunicações e Redes", cor: "#4db6ac" },
  eletromagnetismo: { rotulo: "Eletromagnetismo e Radiofrequência", cor: "#f48fb1" },
  sinais: { rotulo: "Sinais e Processamento", cor: "#9fa8da" },
  estruturas: { rotulo: "Estruturas", cor: "#ef8f7a" },
  geotecnia: { rotulo: "Geotecnia, Geologia e Topografia", cor: "#bcaaa4" },
  hidraulica: { rotulo: "Hidráulica, Saneamento e Recursos Hídricos", cor: "#4dd0e1" },
  transportes: { rotulo: "Transportes e Infraestrutura Viária", cor: "#90a4ae" },
  construcao: { rotulo: "Construção Civil e Materiais", cor: "#f6a6c0" },
  processos: { rotulo: "Processos, Operações e Reatores", cor: "#64b5f6" },
  biotec: { rotulo: "Biologia, Bioquímica e Biotecnologia", cor: "#7bc67e" },
  ambiental: { rotulo: "Meio Ambiente e Efluentes", cor: "#80cbc4" },
  outros: { rotulo: "Outros", cor: "#e2e2e2" },
};

/** Ordem vertical aproximada das faixas de grupo no diagrama do PPC. */
export const ORDEM_GRUPOS: GrupoId[] = [
  "matematica",
  "modelagem",
  "eletronica",
  "quimica",
  "eletrica",
  "fisica",
  "automacao",
  "mecanica",
  "estruturas",
  "geotecnia",
  "hidraulica",
  "transportes",
  "construcao",
  "processos",
  "biotec",
  "ambiental",
  "sinais",
  "eletromagnetismo",
  "comunicacoes",
  "computacao",
  "ia",
  "humanidades",
  "integradora",
  "optativas",
  "outros",
];

/** Normaliza nome para busca no mapeamento (caixa e acentos). */
export function chaveNome(nome: string): string {
  return nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

type Meta = { grupo: GrupoId; tipo: TipoFormacao };

const m = (grupo: GrupoId, tipo: TipoFormacao): Meta => ({ grupo, tipo });

/** Chave: chaveNome(componenteCurricular). Cobre PPC 2010 e PPC 2023. */
const METADADOS: Record<string, Meta> = {
  // ——— Matemática ———
  "calculo diferencial e integral i": m("matematica", "BA"),
  "calculo diferencial e integral ii": m("matematica", "BA"),
  "calculo diferencial e integral iii": m("matematica", "BA"),
  "geometria analitica e algebra linear": m("matematica", "BA"),
  "estatistica e probabilidade": m("matematica", "BA"),
  "equacoes diferenciais": m("matematica", "BA"),
  "equacoes diferenciais a": m("matematica", "BA"),
  "equacoes diferenciais b": m("matematica", "BA"),

  // ——— Química ———
  "quimica geral": m("quimica", "BA"),
  "quimica geral experimental": m("quimica", "BA"),

  // ——— Física ———
  "fenomenos mecanicos": m("fisica", "BA"),
  "laboratorio de fenomenos mecanicos": m("fisica", "BA"),
  "fenomenos termicos, ondulatorios e fluidos": m("fisica", "BA"),
  "laboratorio de fenomenos termicos, ondulatorios e fluidos": m(
    "fisica",
    "BA",
  ),
  "fenomenos eletromagneticos": m("fisica", "BA"),
  "laboratorio de fenomenos eletromagneticos": m("fisica", "BA"),

  // ——— Modelagem, Controle e Aplicações ———
  "modelagem e simulacao de sistemas i": m("modelagem", "PR"),
  "modelagem e simulacao de sistemas ii": m("modelagem", "PR"),
  "modelagem de sistemas dinamicos": m("modelagem", "PR"),
  "controle de sistemas dinamicos": m("modelagem", "PR"),
  "controle digital de sistemas dinamicos": m("modelagem", "ES"),
  "laboratorio de controle de sistemas": m("modelagem", "ES"),
  "controle multivariavel": m("modelagem", "ES"),
  "introducao a robotica": m("modelagem", "ES"),

  // ——— Eletrônica e Aplicações ———
  "sistemas digitais": m("eletronica", "PR"),
  microprocessadores: m("eletronica", "PR"),
  "eletronica i": m("eletronica", "PR"),
  "eletronica ii": m("eletronica", "PR"),
  "instrumentacao e sistemas de medidas": m("eletronica", "ES"),
  "sistemas embarcados": m("eletronica", "ES"),

  // ——— Elétrica e Aplicações ———
  "circuitos eletricos i": m("eletrica", "PR"),
  "laboratorio de circuitos eletricos i": m("eletrica", "PR"),
  "circuitos eletricos ii": m("eletrica", "PR"),
  "maquinas e acionamentos eletricos": m("eletrica", "PR"),
  "laboratorio de maquinas e acionamentos eletricos": m("eletrica", "ES"),
  "laboratorio de maquinas e acionamentos": m("eletrica", "ES"),
  "eletronica de potencia": m("eletrica", "ES"),
  "integracao de sistemas mecatronicos": m("eletrica", "ES"),

  // ——— Automação e Aplicações ———
  "informatica industrial": m("automacao", "PR"),
  "automacao industrial": m("automacao", "ES"),
  "redes industriais de computadores": m("automacao", "ES"),
  "sistemas supervisorios": m("automacao", "ES"),
  "integracao de sistemas automatizados": m("automacao", "ES"),

  // ——— Mecânica e Aplicações ———
  "introducao a engenharia mecatronica": m("mecanica", "ES"),
  "ciencia dos materiais": m("mecanica", "BA"),
  "materiais para engenharia": m("mecanica", "BA"),
  "estatica aplicada as maquinas": m("mecanica", "PR"),
  "resistencia dos materiais": m("mecanica", "PR"),
  "mecanica dos solidos": m("mecanica", "PR"),
  "dinamica aplicada as maquinas": m("mecanica", "PR"),
  "processos de fabricacao": m("mecanica", "PR"),
  "laboratorio de processos de fabricacao": m("mecanica", "PR"),
  "mecanismos e elementos de maquinas": m("mecanica", "PR"),
  "mecanica dos fluidos": m("mecanica", "PR"),
  "mecanica computacional": m("mecanica", "ES"),
  "sistemas mecanicos": m("mecanica", "ES"),
  termodinamica: m("mecanica", "ES"),
  "vibracoes mecanicas": m("mecanica", "ES"),
  "laboratorio de vibracoes mecanicas": m("mecanica", "ES"),

  // ——— Computação e Aplicações ———
  "algoritmos e estrutura de dados i": m("computacao", "PR"),
  "algoritmos e estrutura de dados ii": m("computacao", "PR"),
  "programacao orientada a objetos": m("computacao", "ES"),
  "programacao orientada a objeto": m("computacao", "ES"),
  "calculo numerico": m("computacao", "PR"),
  "projeto e computacao grafica i": m("computacao", "PR"),
  "projeto e computacao grafica ii": m("computacao", "ES"),

  // ——— Humanidades e Expressão Gráfica ———
  "metodologia cientifica": m("humanidades", "BA"),
  "ciencia, tecnologia e sociedade": m("humanidades", "BA"),
  "filosofia da ciencia": m("humanidades", "BA"),
  "meio ambiente e gestao para a sustentabilidade": m("humanidades", "BA"),
  "empreendedorismo, administracao e economia para engenheiros": m(
    "humanidades",
    "BA",
  ),
  "economia e administracao para engenheiros": m("humanidades", "BA"),
  "individuos, grupos e sociedade global": m("humanidades", "BA"),

  // ——— TCC e Integração Curricular ———
  "trabalho de contextualizacao e integracao curricular i": m(
    "integradora",
    "ES",
  ),
  "trabalho de contextualizacao e integracao curricular ii": m(
    "integradora",
    "ES",
  ),
  "trabalho de conclusao de curso i": m("integradora", "ES"),
  "trabalho de conclusao de curso ii": m("integradora", "ES"),
  "estagio supervisionado": m("integradora", "ES"),
};

type Regra = { g: GrupoId; re: RegExp; cursos?: string[] };

const r = (g: GrupoId, re: RegExp, cursos?: string[]): Regra => ({
  g,
  re,
  cursos,
});

const QUIM_BIO = ["quimica", "bioprocessos"];

/**
 * Regras por palavra-chave (sobre `chaveNome`) para o que não está no
 * mapeamento exato acima — disciplinas dos demais cursos e optativas. A
 * PRIMEIRA regra que casar vence, então a ordem importa: regras específicas
 * antes das genéricas.
 */
const REGRAS: Regra[] = [
  // ——— TCC, estágio e integração ———
  r(
    "integradora",
    /trabalho de conclusao|trabalho de contextualizacao|estagio|supervisao de|^seminarios$/,
  ),

  // ——— Humanidades, gestão e expressão gráfica ———
  r(
    "humanidades",
    /libras|lingua.* de sinais|metodologia|redacao cientifica|ciencia, tecnologia e sociedade|filosofia|individuos|empreendedorismo|economi|administracao|mercado de capitais|aplicacoes juridicas|internacionalizacao|engenheiro em seu tempo|expressao grafica|desenho|projeto (arquitetonico )?e computacao grafica|design de documento|^meio ambiente|sustentabilidade/,
  ),

  // ——— Inteligência artificial e dados ———
  r(
    "ia",
    /inteligencia artificial|aprendizado|machine learning|redes neurais|visao computacional|ciencia de dados|heuristicas|bio-inspirados|computacao evolucionaria|sistemas inteligentes|topicos especiais em ia$/,
  ),

  // ——— Modelagem, controle e instrumentação (inclui processos) ———
  r(
    "modelagem",
    /^controle (adaptativo|robusto|multivariavel|digital|de (sistemas|processos)|estatistico)|^modelagem|^identificacao|robotica|^otimizacao|^analise e otimizacao|^instrumentacao (industrial|e controle)/,
  ),

  // ——— Matemática, estatística e pesquisa operacional ———
  r(
    "matematica",
    /^estatistica|probabilidade|^calculo|geometria analitica|algebra linear|equac(ao|oes) diferencia|matematica discreta|^logica$|pesquisa operacional|grafos|teoria dos jogos|metodos (matematicos|numericos|quantitativos)|processos estocasticos|planejamento de experimentos|estocastico/,
  ),

  // ——— Química (básica e analítica) ———
  r(
    "quimica",
    /^quimica (geral|organica|analitica|inorganica)|fundamentos de quimica|fisico-quimica|analise instrumental|eletroquimica|adsorcao|coloidais|polimeric/,
  ),

  // ——— Meio ambiente e efluentes (antes de processos/biotec p/ "efluentes") ———
  r(
    "biotec",
    /biologia|bioquimica|bioinformatica|microbiologia|imunologia|enzimologia|cultura de celulas|engenharia de tecidos|diversidade metabolica|laboratorio biotecnologico|biotecnologia|bebidas|nanotecnologia em bioprocessos|separacao e purificacao/,
  ),
  r(
    "ambiental",
    /ambiental|residuos|efluentes|tratamento de aguas?|aguas residuarias/,
  ),

  // ——— Processos, operações unitárias e reatores (Química/Bioprocessos) ———
  r(
    "processos",
    /operacoes (unitarias|de separacao)|transferencia de massa|reatores?|biorreator|processos? (quimicos|de producao)|principios? de processos|desenvolvimento de processos|engenharia (quimica|de processos)|industria quimica|refino|petroleo|combustao|biocombustiveis|carvao vegetal|mineracao|bioenergia|instalacoes industriais|projetos? e instalacoes|engenharia de bioprocessos|industria biotecnologica|escalonamento|materiais para (a )?industria|tecnologia de|seguranca de processos|controle de qualidade na industria|laboratorio de engenharia/,
  ),
  r("processos", /termodinamica|transferencia de calor|mecanica dos (fluidos|solidos)/, QUIM_BIO),

  // Antenas, propagação etc. só têm identidade própria em Telecomunicações.
  r(
    "eletromagnetismo",
    /antenas|micro-?ondas|propagacao|^eletromagnetismo|metamateriais|radioenlace|radiofrequencia|\brf\b|compatibilidade eletromagnetica/,
    ["telecom"],
  ),

  // ——— Elétrica (antes de eletrônica por "eletrônica de potência") ———
  r(
    "eletrica",
    /instalacoes.*eletric|eletrotecnica|circuitos eletricos|potencia|maquinas|acionamentos|energia eletrica|veiculos eletricos|medidas eletricas|materiais eletricos|compatibilidade eletromagnetica/,
  ),

  // ——— Eletrônica e sistemas embarcados ———
  r(
    "eletronica",
    /eletronica|sistemas digitais|microprocess|microcontrol|embarcados|circuitos logicos|organizacao e (arquitetura|projeto) de computadores|placa de circuito|circuitos e eletronica|ciberfisicos|internet das coisas|amplificadores/,
  ),

  // ——— Automação ———
  r(
    "automacao",
    /automacao|redes industriais|supervisorios|informatica industrial|hidraulicos e pneumaticos|industria 5/,
  ),

  // ——— Computação (antes de Civil por "estruturas de dados") ———
  r(
    "computacao",
    /algoritm|estruturas? de dados|programacao|banco de dados|engenharia de software|sistemas operacionais|compiladores|software|blockchain|criptografia|desenvolvimento de jogos|python|computacao cientifica|sistemas de informacao|engenharia (da |de )?computa|computacional/,
  ),

  // ——— Sinais (antes de comunicações por "sinais de telecomunicações") ———
  r(
    "sinais",
    /sinais|processamento (digital|de audio|multimidia)|fundamentos de processamento|processamento e transmissao digital|deteccao e estimacao|separacao cega/,
  ),

  // ——— Civil ———
  r(
    "geotecnia",
    /solos|fundacoes|geologia|geotecnia|geossinteticos|obras de terra|ensaios de campo|topografia/,
  ),
  r(
    "hidraulica",
    /hidraulic|hidrolog|recursos hidricos|abastecimento|esgoto|saneamento/,
  ),
  r(
    "transportes",
    /transporte|ferrovia|aeroporto|pavimenta|\bvias\b|infraestruturas?\b/,
  ),
  r(
    "estruturas",
    /estrutura|concreto|\baco\b|pontes|ligacoes|edificios|hiperestatic|isostatic|elementos finitos|madeira|torres de transmissao/,
  ),
  r(
    "construcao",
    /construc|tecnicas construtivas|orcamento|patologias|projeto de obras|avaliac|pericias|engenharia civil|instalacoes prediais/,
  ),

  // ——— Comunicações e redes ———
  r(
    "comunicacoes",
    /comunicac|telefonia|^redes|radiodifusao|telecomunica|teoria da informacao|satelite/,
  ),

  // ——— Mecânica e aplicações ———
  r(
    "mecanica",
    /mecanica vetorial|manufatura aditiva|resistencia|mecanica dos|vibracoes|termodinamica|transferencia de calor|dinamica|fabricacao|motores/,
  ),

  // ——— Física ———
  r("fisica", /^fenomenos|^fisica|fundamentos de fisica|astronomia|laboratorio de fenomenos/),
];

/**
 * Correções por curso: um grupo vira outro apenas naquele curso (p.ex. em
 * Civil, tratamento de água/esgoto pertence a Hidráulica e Saneamento).
 */
const REMAP_CURSO: Record<string, Partial<Record<GrupoId, GrupoId>>> = {
  civil: { ambiental: "hidraulica" },
};

/**
 * Exceções por curso ao mapeamento exato da Mecatrônica (mesmo nome, outro
 * grupo): chave = sigla do curso → chaveNome → grupo.
 */
const EXCECOES_CURSO: Record<string, Record<string, GrupoId>> = {
  civil: { "mecanica dos fluidos": "hidraulica" },
  quimica: { "mecanica dos fluidos": "processos" },
  bioprocessos: { "mecanica dos fluidos": "processos" },
};

/** Nomes do mapeamento da Mecatrônica que, nos demais cursos, são expressão gráfica. */
const GRAFICA_FORA_MECATRONICA = new Set(["projeto e computacao grafica i"]);

/**
 * Resolve grupo/tipo de uma disciplina.
 *
 * 1. Mapeamento exato do diagrama do PPC da Mecatrônica (traz também o tipo
 *    de formação BA/PR/ES), com exceções por curso.
 * 2. Regras por palavra-chave (todos os cursos), com remapeamento por curso.
 * 3. Sem correspondência: "optativas" (natureza Optativa) ou "outros".
 */
export function metaDisciplina(
  componenteCurricular: string,
  natureza: string,
  cursoSigla?: string,
): { grupo: GrupoId; tipo: TipoFormacao | null } {
  const chave = chaveNome(componenteCurricular);
  const curso = cursoSigla ?? "";

  const excecao = EXCECOES_CURSO[curso]?.[chave];
  if (excecao) return { grupo: excecao, tipo: METADADOS[chave]?.tipo ?? null };

  const meta = METADADOS[chave];
  if (meta) {
    if (curso !== "mecatronica" && GRAFICA_FORA_MECATRONICA.has(chave))
      return { grupo: "humanidades", tipo: meta.tipo };
    return meta;
  }

  for (const regra of REGRAS) {
    if (regra.cursos && !regra.cursos.includes(curso)) continue;
    if (regra.re.test(chave)) {
      return {
        grupo: REMAP_CURSO[curso]?.[regra.g] ?? regra.g,
        tipo: null,
      };
    }
  }
  return {
    grupo: chaveNome(natureza) === "optativa" ? "optativas" : "outros",
    tipo: null,
  };
}
