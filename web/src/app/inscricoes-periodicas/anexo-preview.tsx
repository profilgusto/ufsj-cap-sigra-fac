"use client";

import { useEffect } from "react";
import type { solicitacaoAnexo } from "@/db/schema";
import { comBasePath } from "@/lib/base-path";
import { ROTULO_ANEXO } from "@/lib/solicitacoes";

type Anexo = typeof solicitacaoAnexo.$inferSelect;

/**
 * Popup de pré-visualização de um anexo, sobreposto ao modal de detalhes
 * (z-index mais alto). Fecha com Esc, clique fora ou o botão ×.
 *
 * O listener de Esc usa a fase de captura + stopPropagation para fechar
 * apenas a pré-visualização primeiro — sem isso, o mesmo Esc também
 * dispararia o listener do modal de detalhes por trás e fecharia os dois de
 * uma vez.
 */
export function AnexoPreview({
  anexo,
  onClose,
}: {
  anexo: Anexo;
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

  const urlPreview = comBasePath(`/api/anexo/${anexo.id}?inline=1`);
  const urlDownload = comBasePath(`/api/anexo/${anexo.id}`);
  const isImagem = anexo.contentType.startsWith("image/");
  const isPdf = anexo.contentType === "application/pdf";

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-ufsj-gray/60 p-3 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="flex h-full w-full flex-col rounded-lg bg-card shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 rounded-t-lg border-b border-ufsj-gray/20 px-5 py-3">
          <div className="min-w-0">
            <p className="truncate font-medium">{ROTULO_ANEXO[anexo.tipo]}</p>
            <p className="truncate text-xs text-ufsj-gray">
              {anexo.nomeOriginal}
            </p>
          </div>
          <div className="flex flex-none items-center gap-4">
            <a
              href={urlDownload}
              className="text-sm text-ufsj-red hover:underline"
            >
              Baixar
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
          {isImagem && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={urlPreview}
              alt={anexo.nomeOriginal}
              className="mx-auto h-full max-h-full max-w-full object-contain"
            />
          )}
          {isPdf && (
            <iframe
              src={urlPreview}
              title={anexo.nomeOriginal}
              className="h-full min-h-0 w-full flex-1 rounded"
            />
          )}
          {!isImagem && !isPdf && (
            <p className="p-6 text-center text-sm text-ufsj-gray">
              Pré-visualização não disponível para este tipo de arquivo.{" "}
              <a href={urlDownload} className="text-ufsj-red underline">
                Baixe o arquivo
              </a>{" "}
              para visualizá-lo.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
