// Imports relativos com extensão para que este módulo também rode fora do
// bundler (scripts de linha de comando via `node`).
import {
  randomBytes,
  scryptSync,
  timingSafeEqual,
  createHash,
} from "node:crypto";

/**
 * Hash de senha com scrypt (node:crypto, sem dependência externa).
 * Formato armazenado: "scrypt:N:r:p:<salt base64>:<hash base64>" — os
 * parâmetros ficam no próprio hash para permitir endurecê-los no futuro
 * sem invalidar senhas antigas.
 */
const N = 16384;
const R = 8;
const P = 1;
const KEYLEN = 64;

export function hashSenha(senha: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(senha, salt, KEYLEN, { N, r: R, p: P });
  return `scrypt:${N}:${R}:${P}:${salt.toString("base64")}:${hash.toString("base64")}`;
}

export function verificarSenha(senha: string, armazenado: string): boolean {
  const partes = armazenado.split(":");
  if (partes.length !== 6 || partes[0] !== "scrypt") return false;
  const [, n, r, p, saltB64, hashB64] = partes;
  const esperado = Buffer.from(hashB64, "base64");
  const calculado = scryptSync(senha, Buffer.from(saltB64, "base64"), esperado.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
  });
  return timingSafeEqual(calculado, esperado);
}

/**
 * Referência curta do hash atual, embutida no token de redefinição de senha:
 * quando a senha muda, a referência muda e o token deixa de valer — tokens de
 * uso único sem precisar de tabela.
 */
export function referenciaSenha(senhaHash: string): string {
  return createHash("sha256").update(senhaHash).digest("base64url").slice(0, 16);
}
