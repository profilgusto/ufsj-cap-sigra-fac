/**
 * Equivalência de disciplinas entre os currículos 2010 e 2023 (Tabela 2 do PPC
 * 2023). A relação vive no banco (`disciplina_equivalencia`): cada disciplina
 * referencia sua(s) equivalente(s) no outro currículo. A tabela exibida na UI é
 * DERIVADA por cruzamento desses pares — ver `montarGruposEquivalencia`.
 *
 * O `const` histórico com a Tabela 2 foi movido para `scripts/seed-equivalencias.ts`,
 * usado uma única vez para popular o banco.
 */

/** Um item de uma célula da tabela: uma disciplina concreta. */
export type ItemEquivalencia = { id: string; nome: string; ch: number };

/** Uma linha da tabela: disciplinas equivalentes entre si nos dois currículos. */
export type LinhaEquivalencia = {
  antigos: ItemEquivalencia[]; // currículo 2010 (vazio = sem equivalente)
  novos: ItemEquivalencia[]; // currículo 2023 (vazio = sem equivalente)
};

/** Normaliza um nome para casamento acento-/caixa-insensível. */
export function normalizarNome(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** Disciplina mínima necessária para montar a tabela de equivalências. */
export type DisciplinaEquiv = {
  id: string;
  nome: string;
  ch: number;
  ano: number; // ano do PPC de origem
  periodo: string; // "1º" | "Optativa" | ...
};

/** Um par de equivalência (ordem canônica não importa aqui). */
export type ParEquivalencia = { disciplinaAId: string; disciplinaBId: string };

/** "1º" → 1; períodos não numéricos (Optativa) vão para o fim. */
function ordemPeriodo(p: string): number {
  const n = parseInt(p, 10);
  return Number.isNaN(n) ? 999 : n;
}

/**
 * Agrupa as disciplinas em componentes conexos do grafo de equivalências
 * (union-find sobre os ids) e devolve uma linha por componente, com os itens de
 * cada lado (antigo/novo) ordenados por nome. Disciplinas sem equivalente viram um
 * componente unitário com o outro lado vazio. As linhas são ordenadas pelo
 * período/nome do item representativo, aproximando a ordem curricular.
 */
export function montarGruposEquivalencia(
  disciplinas: DisciplinaEquiv[],
  pares: ParEquivalencia[],
  anoAntigo: number,
): LinhaEquivalencia[] {
  const parent = new Map<string, string>();
  for (const d of disciplinas) parent.set(d.id, d.id);

  const find = (x: string): string => {
    let raiz = x;
    while (parent.get(raiz) !== raiz) raiz = parent.get(raiz)!;
    // Compressão de caminho.
    let atual = x;
    while (parent.get(atual) !== raiz) {
      const prox = parent.get(atual)!;
      parent.set(atual, raiz);
      atual = prox;
    }
    return raiz;
  };
  const union = (a: string, b: string) => {
    if (!parent.has(a) || !parent.has(b)) return; // ignora ids órfãos
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };

  for (const p of pares) union(p.disciplinaAId, p.disciplinaBId);

  const porRaiz = new Map<string, DisciplinaEquiv[]>();
  for (const d of disciplinas) {
    const raiz = find(d.id);
    const grupo = porRaiz.get(raiz) ?? [];
    grupo.push(d);
    porRaiz.set(raiz, grupo);
  }

  const item = (d: DisciplinaEquiv): ItemEquivalencia => ({
    id: d.id,
    nome: d.nome,
    ch: d.ch,
  });
  const porNome = (a: ItemEquivalencia, b: ItemEquivalencia) =>
    a.nome.localeCompare(b.nome, "pt-BR");

  const linhas = [...porRaiz.values()].map((grupo) => {
    const antigos = grupo
      .filter((d) => d.ano === anoAntigo)
      .map(item)
      .sort(porNome);
    const novos = grupo
      .filter((d) => d.ano !== anoAntigo)
      .map(item)
      .sort(porNome);
    // Chave de ordenação: prioriza o lado 2023 (currículo vigente).
    const rep = grupo.find((d) => d.ano !== anoAntigo) ?? grupo[0];
    return {
      linha: { antigos, novos } satisfies LinhaEquivalencia,
      chave: [ordemPeriodo(rep.periodo), rep.nome] as const,
    };
  });

  linhas.sort((a, b) =>
    a.chave[0] !== b.chave[0]
      ? a.chave[0] - b.chave[0]
      : a.chave[1].localeCompare(b.chave[1], "pt-BR"),
  );

  return linhas.map((l) => l.linha);
}
