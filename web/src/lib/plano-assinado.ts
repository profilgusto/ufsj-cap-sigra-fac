import { detectarTipoArquivo } from "@/lib/arquivo-magic";

/**
 * Regras do arquivo do plano JÁ ASSINADO (docente + coordenação) que a
 * coordenação arquiva no FAC. Módulo sem dependência de servidor: a mesma
 * validação roda no modal (para avisar antes de subir) e na server action
 * (onde ela de fato vale).
 */
export const MAX_PLANO_ASSINADO_BYTES = 1024 * 1024; // 1 MB

export const ROTULO_MAX_PLANO_ASSINADO = "1 MB";

/** Tamanho legível ("312 KB", "1,0 MB") para o resumo do arquivo escolhido. */
export function formatarTamanho(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })} MB`;
}

/**
 * Checagem barata (tipo declarado + tamanho), feita no navegador assim que o
 * arquivo é solto/escolhido. Retorna a mensagem de erro ou `null`.
 */
export function erroDoArquivo(file: File): string | null {
  const ehPdf =
    file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  if (!ehPdf) return "Envie um arquivo PDF.";
  if (file.size === 0) return "O arquivo está vazio.";
  if (file.size > MAX_PLANO_ASSINADO_BYTES)
    return `O arquivo tem ${formatarTamanho(file.size)} — o limite é ${ROTULO_MAX_PLANO_ASSINADO}.`;
  return null;
}

export type PdfValidado =
  | { ok: true; nome: string; bytes: Buffer }
  | { ok: false; erro: string };

/**
 * Validação definitiva, no servidor: além do tamanho, confere os magic bytes
 * ("%PDF-"), já que o `content-type` vem do cliente e pode ser forjado.
 */
export async function validarPdfAssinado(
  arquivo: FormDataEntryValue | null,
): Promise<PdfValidado> {
  if (!(arquivo instanceof File) || arquivo.size === 0)
    return { ok: false, erro: "Nenhum arquivo foi enviado." };

  const erro = erroDoArquivo(arquivo);
  if (erro) return { ok: false, erro };

  const bytes = Buffer.from(await arquivo.arrayBuffer());
  if (detectarTipoArquivo(bytes) !== "pdf")
    return {
      ok: false,
      erro: "O arquivo não é um PDF válido (corrompido ou com extensão trocada).",
    };

  return { ok: true, nome: arquivo.name, bytes };
}

/** Nome de arquivo seguro para compor a chave no Garage (S3). */
export function sanitizarNomeArquivo(nome: string): string {
  return nome.replace(/[^\w.-]+/g, "_").slice(-80) || "plano-assinado.pdf";
}
