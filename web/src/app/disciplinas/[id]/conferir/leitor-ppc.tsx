"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask, TextLayer } from "pdfjs-dist";
import "pdfjs-dist/web/pdf_viewer.css";
import { classesBotao } from "@/components/botao";

type Ajuste = "largura" | "pagina";

// Um documento por URL: navegar entre disciplinas do mesmo PPC (148 páginas)
// não baixa/reanalisa o PDF a cada troca.
const documentos = new Map<string, Promise<PDFDocumentProxy>>();

async function abrir(url: string): Promise<PDFDocumentProxy> {
  let doc = documentos.get(url);
  if (!doc) {
    doc = (async () => {
      const pdfjs = await import("pdfjs-dist");
      if (!pdfjs.GlobalWorkerOptions.workerPort) {
        pdfjs.GlobalWorkerOptions.workerPort = new Worker(
          new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url),
          { type: "module" },
        );
      }
      return pdfjs.getDocument({ url }).promise;
    })();
    documentos.set(url, doc);
    doc.catch(() => documentos.delete(url));
  }
  return doc;
}

/**
 * Leitor de PDF enxuto para a tela de conferência: renderiza só a página do
 * PPC pedida, ocupando todo o espaço disponível (sem miniaturas nem barra do
 * leitor nativo do navegador). Por padrão ajusta à largura, com rolagem
 * vertical; "página inteira" encaixa a página toda na área.
 */
export function LeitorPpc({
  url,
  pagina,
  titulo,
}: {
  url: string;
  pagina: number;
  titulo: string;
}) {
  const areaRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const camadaRef = useRef<HTMLDivElement>(null);
  const envoltRef = useRef<HTMLDivElement>(null);
  const [ajuste, setAjuste] = useState<Ajuste>("largura");
  const [tamanhoArea, setTamanhoArea] = useState<{ w: number; h: number } | null>(
    null,
  );
  const [erro, setErro] = useState<string | null>(null);
  const [total, setTotal] = useState<number | null>(null);

  // Acompanha o tamanho da área (redimensionamento da janela, barra de rolagem…)
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entrada]) => {
      const { width, height } = entrada.contentRect;
      setTamanhoArea((atual) =>
        atual && Math.abs(atual.w - width) < 1 && Math.abs(atual.h - height) < 1
          ? atual
          : { w: width, h: height },
      );
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!tamanhoArea || tamanhoArea.w < 10) return;
    let cancelado = false;
    let tarefa: RenderTask | null = null;
    let camadaTexto: TextLayer | null = null;

    (async () => {
      try {
        const doc = await abrir(url);
        if (cancelado) return;
        setTotal(doc.numPages);
        const alvo = Math.min(Math.max(pagina, 1), doc.numPages);
        const pag = await doc.getPage(alvo);
        if (cancelado) return;

        const base = pag.getViewport({ scale: 1 });
        // Margem de 1 px evita barra de rolagem espúria por arredondamento.
        const larg = tamanhoArea.w - 1;
        const escala =
          ajuste === "largura"
            ? larg / base.width
            : Math.min(larg / base.width, (tamanhoArea.h - 1) / base.height);
        const dpr = window.devicePixelRatio || 1;
        const viewport = pag.getViewport({ scale: escala * dpr });

        const canvas = canvasRef.current;
        if (!canvas) return;
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${Math.floor(viewport.width / dpr)}px`;
        canvas.style.height = `${Math.floor(viewport.height / dpr)}px`;

        const camada = camadaRef.current;
        const envolt = envoltRef.current;
        if (camada && envolt) {
          camada.replaceChildren();
          envolt.style.setProperty("--scale-factor", String(escala));
          envolt.style.setProperty("--total-scale-factor", String(escala));
        }

        tarefa = pag.render({ canvas, viewport });
        await tarefa.promise;
        if (cancelado) return;
        setErro(null);

        // Camada de texto transparente sobre o canvas: permite selecionar/copiar.
        if (camada) {
          const pdfjs = await import("pdfjs-dist");
          if (cancelado) return;
          camadaTexto = new pdfjs.TextLayer({
            textContentSource: pag.streamTextContent(),
            container: camada,
            viewport: pag.getViewport({ scale: escala }),
          });
          await camadaTexto.render();
        }
      } catch (e) {
        // RenderingCancelledException: troca de página/tamanho no meio do render
        if (cancelado || (e as Error)?.name === "RenderingCancelledException") return;
        setErro("Não foi possível carregar o PDF do PPC.");
      }
    })();

    return () => {
      cancelado = true;
      tarefa?.cancel();
      camadaTexto?.cancel();
    };
  }, [url, pagina, ajuste, tamanhoArea]);

  return (
    <div className="relative min-h-0 border-r border-ufsj-gray/40 bg-ufsj-gray/10">
      <div ref={areaRef} className="h-full overflow-auto" aria-label={titulo}>
        <div ref={envoltRef} className="relative w-fit">
          <canvas ref={canvasRef} role="img" aria-label={titulo} className="block bg-white" />
          <div ref={camadaRef} className="textLayer" />
        </div>
      </div>
      {erro && (
        <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-accent">
          {erro}
        </p>
      )}
      <button
        type="button"
        onClick={() => setAjuste(ajuste === "largura" ? "pagina" : "largura")}
        className={`${classesBotao({ tamanho: "xs" })} absolute bottom-3 left-3 bg-card shadow`}
      >
        {ajuste === "largura" ? "página inteira" : "ajustar à largura"}
      </button>
      {total && (
        <span className="absolute bottom-3 right-5 rounded bg-card px-2 py-0.5 text-xs text-ufsj-gray shadow">
          pág. {pagina} / {total}
        </span>
      )}
    </div>
  );
}
