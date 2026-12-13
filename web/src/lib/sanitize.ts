import sanitizeHtml from "sanitize-html";

/**
 * Sanitiza o HTML vindo do editor de texto rico do professor.
 * Permite apenas a formatação prevista: negrito, itálico, sublinhado,
 * listas, tabelas e parágrafos.
 */
export function sanitizarHtmlEditor(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [
      "p", "br", "strong", "b", "em", "i", "u", "s",
      "ol", "ul", "li",
      "table", "thead", "tbody", "tr", "th", "td",
      "h3", "h4", "blockquote",
    ],
    allowedAttributes: {
      th: ["colspan", "rowspan"],
      td: ["colspan", "rowspan"],
      // único estilo inline aceito: o recuo de parágrafo feito com TAB, que
      // precisa chegar até o HTML do PDF (ver a extensão `Recuo` do editor)
      // `data-competencia` marca o parágrafo que o editor mostra como card de
      // competência do PPC (extensão `Competencia`)
      p: ["style", "data-competencia"],
    },
    allowedStyles: {
      p: { "padding-left": [/^\d+(\.\d+)?ch$/] },
    },
    // fora isso, remove estilos inline e classes — a formatação visual é do
    // template
  });
}
