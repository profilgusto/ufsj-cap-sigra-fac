"use client";

import { useEffect } from "react";
import { classesBotao } from "@/components/botao";

/**
 * Prévia do PDF do plano sobreposta à página, no mesmo padrão da
 * pré-visualização de anexos das solicitações periódicas: fundo esmaecido com
 * blur, caixa central com o PDF em iframe. Fecha com Esc, clique fora ou ×.
 */
export function PreviewPdf({
  href,
  hrefDownload,
  titulo,
  onClose,
}: {
  href: string;
  /** Mesma rota, servida como anexo — o botão "Baixar PDF". */
  hrefDownload: string;
  titulo: string;
  onClose: () => void;
}) {
  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    }
    document.addEventListener("keydown", aoTeclar, true);
    return () => document.removeEventListener("keydown", aoTeclar, true);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-ufsj-gray/60 p-3 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        className="flex h-full w-full max-w-5xl flex-col rounded-lg bg-card shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 rounded-t-lg border-b border-ufsj-gray/20 px-5 py-3">
          <div className="min-w-0">
            <p className="truncate font-medium">{titulo}</p>
            <p className="truncate text-xs text-ufsj-gray">
              Gerado com os dados já salvos do plano.
            </p>
          </div>
          <div className="flex flex-none items-center gap-4">
            {/* O nome do arquivo vem do Content-Disposition da rota (?download),
                para não divergir do padrão usado nos PDFs já publicados. */}
            <a href={hrefDownload} download className={classesBotao()}>
              Baixar PDF
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="text-2xl leading-none text-ufsj-gray hover:text-accent"
            >
              ×
            </button>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-auto rounded-b-lg bg-ufsj-gray/5 p-2">
          <iframe
            src={href}
            title={titulo}
            className="h-full min-h-0 w-full flex-1 rounded"
          />
        </div>
      </div>
    </div>
  );
}
