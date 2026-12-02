/**
 * Prefixo sob o qual a app é servida (ex.: "/fac" em produção; "" em dev).
 *
 * O roteador do Next (Link, redirect, useRouter) aplica o basePath sozinho,
 * mas referências "cruas" — <img>/<Image src>, <a href> para route handlers
 * (/api/...) — não ganham o prefixo automaticamente e devem usar este helper.
 * NEXT_PUBLIC_BASE_PATH é inlinada no build (mesmo momento em que o basePath
 * do next.config.ts é fixado), então servidor e cliente veem o mesmo valor.
 */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export function comBasePath(caminho: string): string {
  return `${BASE_PATH}${caminho}`;
}
