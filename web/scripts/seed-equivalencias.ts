/**
 * Popula `disciplina_equivalencia` a partir da Tabela 2 do PPC 2023 (a mesma
 * lista que antes era um `const` na UI). Idempotente.
 *
 * Uso (na raiz de web/, com o Postgres do compose no ar e após as migrações):
 *   npm run seed:equivalencias
 *
 * Para cada linha da tabela, resolve os nomes do lado "antigos" contra as
 * disciplinas do PPC 2010 e os do lado "novos" contra as do PPC 2023, e insere
 * o produto cartesiano antigos×novos como pares canônicos (a_id < b_id).
 * Rótulos abstratos ("Optativa I" etc.) não têm disciplina correspondente e são
 * pulados com aviso.
 */
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { ppc, disciplina, disciplinaEquivalencia } from "../src/db/schema.ts";
import { normalizarNome } from "../src/app/disciplinas/equivalencias.ts";

/** Uma linha da tabela: nomes equivalentes entre si nos dois currículos. */
type Linha = { antigos: string[]; novos: string[] };

// Tabela 2 do PPC 2023 (págs. 30–31). Só os nomes importam aqui — a CH da UI
// passa a vir da própria disciplina.
const EQUIVALENCIAS: Linha[] = [
  { antigos: ["Cálculo Diferencial e Integral I"], novos: ["Cálculo Diferencial e Integral I"] },
  { antigos: ["Sistemas Digitais"], novos: ["Sistemas Digitais"] },
  { antigos: ["Algoritmos e Estrutura de Dados I"], novos: ["Algoritmos e Estrutura de Dados I"] },
  { antigos: ["Química Geral"], novos: ["Química Geral"] },
  { antigos: ["Química Geral Experimental"], novos: ["Química Geral Experimental"] },
  { antigos: ["Introdução a Engenharia Mecatrônica"], novos: ["Introdução à Engenharia Mecatrônica"] },
  { antigos: ["Metodologia Científica"], novos: ["Metodologia Científica"] },
  { antigos: ["Cálculo Diferencial e Integral II"], novos: ["Cálculo Diferencial e Integral II"] },
  {
    antigos: ["Fenômenos Mecânicos"],
    novos: ["Fenômenos Mecânicos", "Laboratório de Fenômenos Mecânicos"],
  },
  { antigos: ["Algoritmos e Estrutura de Dados II"], novos: ["Algoritmos e Estrutura de Dados II"] },
  { antigos: ["Geometria Analítica e Álgebra Linear"], novos: ["Geometria Analítica e Álgebra Linear"] },
  { antigos: ["Indivíduos, Grupos e Sociedade Global"], novos: ["Filosofia da Ciência"] },
  { antigos: ["Ciência, Tecnologia e Sociedade"], novos: ["Ciência, Tecnologia e Sociedade"] },
  { antigos: ["Cálculo Diferencial e Integral III"], novos: ["Cálculo Diferencial e Integral III"] },
  {
    antigos: ["Fenômenos Térmicos, Ondulatórios e Fluidos"],
    novos: [
      "Fenômenos Térmicos, Ondulatórios e Fluidos",
      "Laboratório de Fenômenos Térmicos, Ondulatórios e Fluidos",
    ],
  },
  { antigos: ["Programação Orientada a Objeto"], novos: ["Programação Orientada a Objetos"] },
  { antigos: ["Estatística e Probabilidade"], novos: ["Estatística e Probabilidade"] },
  {
    antigos: ["Economia e Administração para Engenheiros"],
    novos: ["Empreendedorismo, Administração e Economia para Engenheiros"],
  },
  { antigos: ["Equações Diferenciais A"], novos: ["Equações Diferenciais"] },
  {
    antigos: ["Fenômenos Eletromagnéticos"],
    novos: ["Fenômenos Eletromagnéticos", "Laboratório de Fenômenos Eletromagnéticos"],
  },
  { antigos: ["Cálculo Numérico"], novos: ["Cálculo Numérico"] },
  { antigos: ["Microprocessadores"], novos: ["Microprocessadores"] },
  { antigos: ["Materiais para Engenharia"], novos: ["Ciência dos Materiais"] },
  { antigos: ["Equações Diferenciais B"], novos: ["Modelagem e Simulação de Sistemas I"] },
  {
    antigos: ["Circuitos Elétricos I"],
    novos: ["Circuitos Elétricos I", "Laboratório de Circuitos Elétricos I"],
  },
  { antigos: ["Projeto e Computação Gráfica I"], novos: ["Projeto e Computação Gráfica I"] },
  {
    antigos: ["Processos de Fabricação"],
    novos: ["Processos de Fabricação", "Laboratório de Processos de Fabricação"],
  },
  { antigos: ["Estática Aplicada às Máquinas"], novos: ["Estática Aplicada às Máquinas"] },
  {
    antigos: ["Meio Ambiente e Gestão para a Sustentabilidade"],
    novos: ["Meio Ambiente e Gestão para a Sustentabilidade"],
  },
  { antigos: ["Modelagem de Sistemas Dinâmicos"], novos: ["Modelagem e Simulação de Sistemas II"] },
  { antigos: ["Eletrônica I"], novos: ["Eletrônica I"] },
  { antigos: ["Projeto e Computação Gráfica II"], novos: ["Projeto e Computação Gráfica II"] },
  { antigos: ["Mecânica dos Sólidos"], novos: ["Resistência dos Materiais"] },
  { antigos: ["Dinâmica Aplicada às Máquinas"], novos: ["Dinâmica Aplicada às Máquinas"] },
  { antigos: ["Controle de Sistemas Dinâmicos"], novos: ["Controle de Sistemas Dinâmicos"] },
  { antigos: ["Eletrônica II"], novos: ["Eletrônica II"] },
  { antigos: ["Máquinas e Acionamentos Elétricos"], novos: ["Máquinas e acionamentos elétricos"] },
  { antigos: ["Informática Industrial"], novos: ["Informática Industrial"] },
  { antigos: ["Mecanismos e Elementos de Máquinas"], novos: ["Mecanismos e Elementos de Máquinas"] },
  { antigos: ["Controle Digital de Sistemas Dinâmicos"], novos: ["Controle Digital de Sistemas Dinâmicos"] },
  {
    antigos: ["Laboratório de Máquinas e Acionamentos"],
    novos: ["Laboratório de Máquinas e Acionamentos Elétricos"],
  },
  {
    antigos: [
      "Eletrônica de Potência",
      "Redes Industriais de Computadores",
      "Sistemas Supervisórios",
      "Mecânica Computacional",
    ],
    novos: ["Automação Industrial"],
  },
  { antigos: ["Instrumentação e Sistemas de Medidas"], novos: ["Instrumentação e Sistemas de Medidas"] },
  { antigos: ["Controle Multivariável"], novos: [] },
  { antigos: ["Sistemas Embarcados"], novos: ["Sistemas Embarcados"] },
  {
    antigos: ["Sistemas Mecânicos"],
    novos: ["Vibrações Mecânicas", "Laboratório de Vibrações Mecânicas"],
  },
  { antigos: ["Introdução a Robótica"], novos: ["Introdução à Robótica"] },
  { antigos: ["Integração de Sistemas Automatizados"], novos: ["Integração de Sistemas Mecatrônicos"] },
  { antigos: [], novos: ["Circuitos Elétricos II"] },
  { antigos: [], novos: ["Laboratório de Controle de Sistemas"] },
  { antigos: [], novos: ["Mecânica dos Fluidos"] },
  { antigos: [], novos: ["Eletrônica de Potência"] },
  { antigos: [], novos: ["Termodinâmica"] },
];

const client = postgres(
  process.env.DATABASE_URL ?? "postgres://planos:planos@localhost:5432/planos",
);
const db = drizzle(client);

const ppcs = await db.select().from(ppc);
const anoPorId = new Map(ppcs.map((p) => [p.id, p.ano]));

const todas = await db.select().from(disciplina);
const idPorNome2010 = new Map<string, string>();
const idPorNome2023 = new Map<string, string>();
for (const d of todas) {
  const chave = normalizarNome(d.componenteCurricular);
  if (anoPorId.get(d.ppcId) === 2010) idPorNome2010.set(chave, d.id);
  else if (anoPorId.get(d.ppcId) === 2023) idPorNome2023.set(chave, d.id);
}

/** Resolve nomes contra o mapa do PPC; acumula os que não têm disciplina. */
function resolver(
  nomes: string[],
  mapa: Map<string, string>,
  faltando: Set<string>,
): string[] {
  const ids: string[] = [];
  for (const nome of nomes) {
    const id = mapa.get(normalizarNome(nome));
    if (id) ids.push(id);
    else faltando.add(nome);
  }
  return ids;
}

const faltando = new Set<string>();
// Pares canônicos (a < b) deduplicados por chave "a|b".
const pares = new Map<string, { disciplinaAId: string; disciplinaBId: string }>();

for (const linha of EQUIVALENCIAS) {
  const idsAntigos = resolver(linha.antigos, idPorNome2010, faltando);
  const idsNovos = resolver(linha.novos, idPorNome2023, faltando);
  for (const a of idsAntigos) {
    for (const b of idsNovos) {
      const [x, y] = a < b ? [a, b] : [b, a];
      pares.set(`${x}|${y}`, { disciplinaAId: x, disciplinaBId: y });
    }
  }
}

const valores = [...pares.values()];
if (valores.length > 0) {
  await db
    .insert(disciplinaEquivalencia)
    .values(valores)
    .onConflictDoNothing();
}

console.log(`Equivalências inseridas (ou já existentes): ${valores.length} pares.`);
if (faltando.size > 0) {
  console.warn(
    `Sem disciplina correspondente (puladas): ${[...faltando].join(", ")}`,
  );
}

await client.end();
