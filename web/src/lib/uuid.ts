/** UUID (qualquer versão) em formato canônico. Evita erro 22P02 do Postgres em ids malformados vindos da URL. */
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function ehUuid(valor: unknown): valor is string {
  return typeof valor === "string" && UUID_RE.test(valor);
}
