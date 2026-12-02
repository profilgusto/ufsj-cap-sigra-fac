/**
 * Violação de unicidade do Postgres (código 23505). O drizzle embrulha o erro
 * do driver, então o código confiável está em `err.cause`, não no `String(err)`.
 */
export function isUniqueViolation(err: unknown): boolean {
  return codigoErro(err) === "23505";
}

/** Violação de chave estrangeira do Postgres (código 23503). */
export function isForeignKeyViolation(err: unknown): boolean {
  return codigoErro(err) === "23503";
}

/** Código SQLSTATE do erro do driver, embrulhado pelo drizzle em `err.cause`. */
function codigoErro(err: unknown): string | undefined {
  return typeof err === "object" &&
    err !== null &&
    "cause" in err
    ? (err as { cause?: { code?: string } }).cause?.code
    : undefined;
}
