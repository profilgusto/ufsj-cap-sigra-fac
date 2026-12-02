/**
 * Normaliza nomes próprios para "caixa de título" no padrão do português:
 * cada nome/sobrenome com apenas a inicial maiúscula (ex.: "EVA MOREIRA
 * BARBERINO" → "Eva Moreira Barberino"), mantendo em minúsculo os conectivos
 * ("de", "da", "e"…) — exceto quando são a primeira palavra. Usado tanto na
 * extração do PDF do SIGAA (src/lib/alunos-pdf.ts), que vem em CAIXA ALTA,
 * quanto no script de normalização das linhas já gravadas.
 */

/** Conectivos que ficam em minúsculo no meio do nome. */
const CONECTIVOS = new Set([
  "de",
  "da",
  "do",
  "das",
  "dos",
  "e",
  "du",
  "del",
  "della",
  "van",
  "von",
  "der",
  "di",
  "la",
  "le",
]);

/** Capitaliza um segmento, respeitando separadores internos (hífen, apóstrofo). */
function capitalizarSegmento(palavra: string): string {
  return palavra.replace(
    /[\p{L}\p{N}]+/gu,
    (parte) => parte.charAt(0).toLocaleUpperCase("pt-BR") + parte.slice(1).toLocaleLowerCase("pt-BR"),
  );
}

export function formatarNomeProprio(nome: string): string {
  const palavras = nome.trim().split(/\s+/);
  return palavras
    .map((palavra, i) => {
      const minuscula = palavra.toLocaleLowerCase("pt-BR");
      if (i > 0 && CONECTIVOS.has(minuscula)) return minuscula;
      return capitalizarSegmento(palavra);
    })
    .join(" ");
}
