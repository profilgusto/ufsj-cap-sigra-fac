/** Palavras que ficam em minúsculas no meio de um nome (ex.: "Engenharia da Computação"). */
const CONECTIVOS = new Set(["a", "o", "e", "de", "da", "do", "das", "dos", "em", "para"]);
/** Siglas que permanecem em maiúsculas. */
const SIGLAS = new Set(["ia", "cap", "ufsj", "sigra", "ppc"]);

/**
 * "Usando Maiúsculas Primeiro": converte texto em CAIXA ALTA para a grafia com
 * a inicial de cada palavra em maiúscula (conectivos em minúscula, siglas
 * preservadas). Texto que já tem minúsculas não é alterado.
 */
export function maiusculasPrimeiro(texto: string): string {
  if (texto !== texto.toUpperCase() || texto === texto.toLowerCase()) return texto;
  return texto
    .toLowerCase()
    .split(/(\s+)/)
    .map((parte, i) => {
      if (/^\s*$/.test(parte)) return parte;
      if (SIGLAS.has(parte)) return parte.toUpperCase();
      if (i > 0 && CONECTIVOS.has(parte)) return parte;
      return parte.charAt(0).toUpperCase() + parte.slice(1);
    })
    .join("");
}
