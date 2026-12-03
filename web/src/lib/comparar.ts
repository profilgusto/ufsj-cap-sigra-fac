import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Compara dois textos secretos (ex.: códigos de verificação) em tempo
 * constante. Os dois lados passam por SHA-256 antes, para que
 * `timingSafeEqual` receba sempre buffers de mesmo tamanho (e o tamanho do
 * segredo também não vaze pelo tempo da comparação).
 */
export function iguaisConstante(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}
