/**
 * Chave de assinatura dos JWTs (sessão, links de edição, inscrição).
 *
 * O repositório é público: o valor de desenvolvimento abaixo é conhecido por
 * todos. Por isso, em produção a ausência de `JWT_SECRET` é erro fatal —
 * nunca se assina nem se valida token com a chave pública. Avaliada sob
 * demanda (não no import) para não quebrar o `next build`.
 */
const SEGREDO_DEV = "dev-secret-trocar-em-producao";

export function segredoJwt(): Uint8Array {
  const valor = process.env.JWT_SECRET;
  if (!valor && process.env.NODE_ENV === "production") {
    throw new Error("JWT_SECRET não definido (obrigatório em produção)");
  }
  return new TextEncoder().encode(valor || SEGREDO_DEV);
}
