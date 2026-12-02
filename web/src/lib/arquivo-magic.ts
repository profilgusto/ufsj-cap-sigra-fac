/**
 * Detecção do tipo REAL de um arquivo pelos "magic bytes" (assinatura inicial),
 * independente do `content-type` declarado pelo navegador — que é informado
 * pelo cliente e pode ser forjado. Cobre apenas os formatos aceitos nos anexos.
 */
export type TipoArquivo = "pdf" | "png" | "jpeg" | "desconhecido";

function comecaCom(bytes: Uint8Array, assinatura: number[]): boolean {
  if (bytes.length < assinatura.length) return false;
  for (let i = 0; i < assinatura.length; i++) {
    if (bytes[i] !== assinatura[i]) return false;
  }
  return true;
}

const SIG_PDF = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"
const SIG_PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const SIG_JPEG = [0xff, 0xd8, 0xff];

export function detectarTipoArquivo(bytes: Uint8Array): TipoArquivo {
  if (comecaCom(bytes, SIG_PDF)) return "pdf";
  if (comecaCom(bytes, SIG_PNG)) return "png";
  if (comecaCom(bytes, SIG_JPEG)) return "jpeg";
  return "desconhecido";
}
