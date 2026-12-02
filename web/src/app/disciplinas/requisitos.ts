import { chaveNome } from "./mapa-metadados";

/** Disciplina candidata a ser citada num requisito. */
export type Candidata = { id: string; chave: string };

/** Um trecho do texto do requisito; com `id` quando é um nome reconhecido. */
export type Trecho = { texto: string; id?: string };

/**
 * Monta as candidatas de um requisito a partir de uma lista de disciplinas,
 * excluindo `exclusivoId` e ordenando do maior nome para o menor (para casar
 * "Circuitos Elétricos II" antes de "Circuitos Elétricos I").
 */
export function candidatasDe(
  disciplinas: { id: string; componenteCurricular: string }[],
  exclusivoId?: string,
): Candidata[] {
  return disciplinas
    .filter((o) => o.id !== exclusivoId)
    .map((o) => ({ id: o.id, chave: chaveNome(o.componenteCurricular) }))
    .sort((a, b) => b.chave.length - a.chave.length);
}

/**
 * Normaliza como {@link chaveNome} (caixa/acentos) mas preservando o
 * comprimento do texto, para que as posições casadas mapeiem de volta ao
 * texto original — permitindo transformar cada nome citado em link.
 */
function normalizarPreservandoTamanho(texto: string): string {
  return Array.from(texto)
    .map((ch) => {
      const n = ch
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase();
      return n.length === 1 ? n : ch;
    })
    .join("");
}

/**
 * Quebra o texto de um requisito em trechos, marcando com o id da disciplina
 * os nomes reconhecidos. Casa do maior nome para o menor e não sobrepõe, para
 * que "Circuitos Elétricos I" não case dentro de "Circuitos Elétricos II".
 */
export function trechosRequisito(
  texto: string,
  candidatas: Candidata[],
): Trecho[] {
  const norm = normalizarPreservandoTamanho(texto);
  const ocupado = new Array(texto.length).fill(false);
  const casados: { inicio: number; fim: number; id: string }[] = [];

  for (const c of candidatas) {
    if (!c.chave) continue;
    let de = 0;
    for (;;) {
      const pos = norm.indexOf(c.chave, de);
      if (pos === -1) break;
      const fim = pos + c.chave.length;
      let livre = true;
      for (let i = pos; i < fim; i++) if (ocupado[i]) livre = false;
      if (livre) {
        for (let i = pos; i < fim; i++) ocupado[i] = true;
        casados.push({ inicio: pos, fim, id: c.id });
      }
      de = fim;
    }
  }

  casados.sort((a, b) => a.inicio - b.inicio);
  const trechos: Trecho[] = [];
  let cursor = 0;
  for (const m of casados) {
    if (m.inicio > cursor)
      trechos.push({ texto: texto.slice(cursor, m.inicio) });
    trechos.push({ texto: texto.slice(m.inicio, m.fim), id: m.id });
    cursor = m.fim;
  }
  if (cursor < texto.length) trechos.push({ texto: texto.slice(cursor) });
  return trechos;
}
