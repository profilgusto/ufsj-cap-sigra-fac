"use client";

import { useEffect } from "react";
import { classesBotao } from "@/components/botao";
import { LeitorPdf } from "@/components/leitor-pdf";
import { comBasePath } from "@/lib/base-path";

/**
 * Popup de PDF único do FAC: usado na análise do plano (/planos-ensino) e no
 * link mágico de preenchimento. Sobrepõe-se ao que estiver na tela (z-index
 * alto o bastante para ficar acima de outro modal) e mostra o PDF no leitor
 * próprio (`LeitorPdf`), com um indicador de "gerando o PDF…" enquanto o
 * servidor o renderiza. Fecha com Esc, clique fora ou o botão ×.
 *
 * O listener de Esc usa a fase de captura + stopPropagation; um modal por trás
 * ignora o Esc enquanto este popup está aberto, para que uma tecla feche só a
 * pré-visualização. O clique no backdrop também é contido aqui, senão chegaria
 * ao backdrop de trás e fecharia os dois de uma vez.
 */
export function PdfModal({
  url,
  downloadHref,
  titulo,
  subtitulo,
  acao,
  onClose,
}: {
  /** Rota que devolve o PDF para exibição (já com o basePath). */
  url: string;
  /** Mesma rota servida como anexo — o botão "Baixar". */
  downloadHref: string;
  titulo: string;
  subtitulo?: string;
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
        className="flex h-full w-full max-w-5xl flex-col rounded-lg bg-card shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 rounded-t-lg border-b border-ufsj-gray/20 px-5 py-3">
          <div className="min-w-0">
            <p className="truncate font-medium">{titulo}</p>
            {subtitulo && (
              <p className="truncate text-xs text-ufsj-gray">{subtitulo}</p>
            )}
          </div>
          <div className="flex flex-none items-center gap-4">
            {acao ?? (
              // `<a>` com as classes do botão: o download é navegação, não uma
              // ação de script. O nome do arquivo vem do Content-Disposition.
              <a
                href={downloadHref}
                download
                className={classesBotao({ tamanho: "sm" })}
              >
                Baixar PDF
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
        <div className="min-h-0 flex-1 rounded-b-lg bg-ufsj-gray/10">
          <LeitorPdf url={url} titulo={titulo} />
        </div>
      </div>
    </div>
  );
}

/**
 * PDF de uma oferta: o `gerado` na hora pelo FAC (padrão) ou o `assinado`
 * que a coordenação arquivou depois da coleta.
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
  arquivo?: "gerado" | "assinado";
  acao?: React.ReactNode;
  onClose: () => void;
}) {
  const base =
    arquivo === "assinado"
      ? `/api/plano-assinado/${ofertaId}`
      : `/api/pdf/oferta/${ofertaId}`;
  return (
    <PdfModal
      url={comBasePath(`${base}?inline=1`)}
      downloadHref={comBasePath(base)}
      titulo={titulo}
      acao={acao}
      onClose={onClose}
    />
  );
}
