"use client";

import { useEffect } from "react";
import { classesBotao } from "@/components/botao";
import { comBasePath } from "@/lib/base-path";

/**
 * Popup com o PDF do plano de uma oferta, sobreposto ao que estiver na tela
 * (z-index alto o bastante para ficar acima de outro modal). Fecha com Esc,
 * clique fora ou o botão ×.
 *
 * O listener de Esc usa a fase de captura + stopPropagation; um modal por trás
 * ignora o Esc enquanto este popup está aberto, para que uma tecla feche só a
 * pré-visualização. O clique no backdrop também é contido aqui, senão chegaria
 * ao backdrop de trás e fecharia os dois de uma vez.
 */
export function PdfPreview({
  ofertaId,
  titulo,
  arquivo = "gerado",
  acao,
  onClose,
}: {
  ofertaId: string;
  titulo: string;
  /**
   * Qual PDF da oferta exibir: o `gerado` pelo FAC (padrão) ou o `assinado`
   * que a coordenação arquivou depois da coleta.
   */
  arquivo?: "gerado" | "assinado";
  /**
   * Substitui o botão "Baixar" do cabeçalho quando a tela tem uma ação mais
   * específica para o documento (por exemplo, coletá-lo para assinatura).
   */
  acao?: React.ReactNode;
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

  const base =
    arquivo === "assinado"
      ? `/api/plano-assinado/${ofertaId}`
      : `/api/pdf/oferta/${ofertaId}`;
  const url = comBasePath(`${base}?inline=1`);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-ufsj-gray/60 p-3 backdrop-blur-sm sm:p-4"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        className="flex h-full w-full flex-col rounded-lg bg-card shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 rounded-t-lg border-b border-ufsj-gray/20 px-5 py-3">
          <p className="min-w-0 truncate font-medium">{titulo}</p>
          <div className="flex flex-none items-center gap-4">
            {acao ?? (
              // `<a>` com as classes do botão: o download é navegação, não uma
              // ação de script.
              <a
                href={comBasePath(base)}
                className={classesBotao({ tamanho: "sm" })}
              >
                Baixar
              </a>
            )}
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
            src={url}
            title={titulo}
            className="h-full min-h-0 w-full flex-1 rounded"
          />
        </div>
      </div>
    </div>
  );
}
