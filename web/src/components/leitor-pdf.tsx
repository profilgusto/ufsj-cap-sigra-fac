"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  PDFDocumentLoadingTask,
  PDFDocumentProxy,
  RenderTask,
  TextLayer,
} from "pdfjs-dist";
import "pdfjs-dist/web/pdf_viewer.css";
import { classesBotao } from "@/components/botao";

/**
 * Leitor de PDF próprio do FAC (pdf.js), no lugar do visualizador nativo do
 * navegador — que muda de um navegador para outro. Baixa o PDF por `fetch`
 * (assim há um estado de "gerando…" enquanto o servidor renderiza, o que em
 * produção pode demorar) e desenha todas as páginas, em rolagem contínua, com
 * camada de texto selecionável e zoom.
 */

const ZOOM_MIN = 0.5;
const ZOOM_MAX = 3;
const ZOOM_PASSO = 0.25;

/** Carrega o pdf.js e registra o worker uma única vez. */
async function carregarPdfjs() {
  const pdfjs = await import("pdfjs-dist");
  if (!pdfjs.GlobalWorkerOptions.workerPort) {
    pdfjs.GlobalWorkerOptions.workerPort = new Worker(
      new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url),
      { type: "module" },
    );
  }
  return pdfjs;
}

function mensagemDeStatus(status: number): string {
  if (status === 401 || status === 403) {
    return "Você não tem permissão para ver este PDF (ou o link expirou).";
  }
  if (status === 404) return "PDF não encontrado.";
  return "O servidor não conseguiu gerar o PDF. Tente novamente em instantes.";
}

type Estado =
  | { tipo: "carregando" }
  | { tipo: "erro"; mensagem: string }
  | { tipo: "pronto"; doc: PDFDocumentProxy };

export function LeitorPdf({ url, titulo }: { url: string; titulo: string }) {
  const [estado, setEstado] = useState<Estado>({ tipo: "carregando" });
  // Incrementa para refazer a requisição ("Tentar de novo"). Trocar de `url`
  // remonta o componente (o modal é montado a cada abertura).
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    const aborto = new AbortController();
    let tarefa: PDFDocumentLoadingTask | null = null;
    let cancelado = false;

    (async () => {
      try {
        const [pdfjs, res] = await Promise.all([
          carregarPdfjs(),
          // `no-store`: cada abertura gera o PDF de novo (o FAC não guarda PDFs).
          fetch(url, { signal: aborto.signal, cache: "no-store" }),
        ]);
        if (!res.ok) {
          if (!cancelado) {
            setEstado({ tipo: "erro", mensagem: mensagemDeStatus(res.status) });
          }
          return;
        }
        const bytes = new Uint8Array(await res.arrayBuffer());
        tarefa = pdfjs.getDocument({ data: bytes });
        const doc = await tarefa.promise;
        if (cancelado) return;
        setEstado({ tipo: "pronto", doc });
      } catch (e) {
        if (cancelado || (e as Error)?.name === "AbortError") return;
        setEstado({
          tipo: "erro",
          mensagem: "Não foi possível carregar o PDF. Verifique a conexão e tente de novo.",
        });
      }
    })();

    return () => {
      cancelado = true;
      aborto.abort();
      // Libera o documento no worker (destruir a tarefa derruba o PDF aberto).
      void tarefa?.destroy();
    };
  }, [url, tentativa]);

  if (estado.tipo === "carregando") {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center"
      >
        <span
          aria-hidden="true"
          className="h-10 w-10 animate-spin rounded-full border-4 border-ufsj-gray/20 border-t-accent"
        />
        <div>
          <p className="font-medium text-ink">Gerando o PDF…</p>
          <p className="mt-1 text-sm text-ufsj-gray">
            Isso pode levar alguns segundos.
          </p>
        </div>
      </div>
    );
  }

  if (estado.tipo === "erro") {
    return (
      <div
        role="alert"
        className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center"
      >
        <p className="text-sm text-accent">{estado.mensagem}</p>
        <button
          type="button"
          onClick={() => {
            setEstado({ tipo: "carregando" });
            setTentativa((n) => n + 1);
          }}
          className={classesBotao({ tamanho: "sm" })}
        >
          Tentar de novo
        </button>
      </div>
    );
  }

  return <Paginas doc={estado.doc} titulo={titulo} />;
}

/** Páginas em rolagem contínua + barra de zoom e indicador de página. */
function Paginas({ doc, titulo }: { doc: PDFDocumentProxy; titulo: string }) {
  const areaRef = useRef<HTMLDivElement>(null);
  const [larguraArea, setLarguraArea] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [atual, setAtual] = useState(1);
  const [proporcao, setProporcao] = useState(Math.SQRT2); // A4 até medir a 1ª página

  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entrada]) => {
      const w = Math.floor(entrada.contentRect.width);
      setLarguraArea((a) => (Math.abs(a - w) < 1 ? a : w));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    let cancelado = false;
    doc.getPage(1).then((p) => {
      if (cancelado) return;
      const v = p.getViewport({ scale: 1 });
      setProporcao(v.height / v.width);
    });
    return () => {
      cancelado = true;
    };
  }, [doc]);

  // Página "atual" = a que ocupa o centro da área visível.
  const aoRolar = useCallback(() => {
    const area = areaRef.current;
    if (!area) return;
    const centro = area.scrollTop + area.clientHeight / 2;
    const paginas = area.querySelectorAll<HTMLElement>("[data-pagina]");
    for (const p of paginas) {
      if (p.offsetTop + p.offsetHeight >= centro) {
        setAtual(Number(p.dataset.pagina));
        return;
      }
    }
  }, []);

  // Largura útil: respiro de 16px de cada lado; o zoom multiplica a largura.
  const larguraPagina = Math.max(larguraArea - 32, 100) * zoom;
  const mudarZoom = (delta: number) =>
    setZoom((z) =>
      Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round((z + delta) * 100) / 100)),
    );

  return (
    <div className="relative flex h-full min-h-0 flex-col">
      <div
        ref={areaRef}
        onScroll={aoRolar}
        aria-label={titulo}
        className="min-h-0 flex-1 overflow-auto"
      >
        <div
          className="mx-auto flex flex-col gap-3 py-4"
          style={{ width: larguraPagina }}
        >
          {larguraArea > 0 &&
            Array.from({ length: doc.numPages }, (_, i) => (
              <Pagina
                key={i + 1}
                doc={doc}
                numero={i + 1}
                largura={larguraPagina}
                proporcao={proporcao}
              />
            ))}
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
        <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-ufsj-gray/20 bg-card px-2 py-1 text-xs text-ink shadow">
          <button
            type="button"
            onClick={() => mudarZoom(-ZOOM_PASSO)}
            disabled={zoom <= ZOOM_MIN}
            aria-label="Diminuir zoom"
            className="h-7 w-7 rounded-full text-base hover:bg-ufsj-gray/10 disabled:opacity-40"
          >
            −
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            title="Ajustar à largura"
            className="min-w-12 rounded px-1 py-1 tabular-nums hover:bg-ufsj-gray/10"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => mudarZoom(ZOOM_PASSO)}
            disabled={zoom >= ZOOM_MAX}
            aria-label="Aumentar zoom"
            className="h-7 w-7 rounded-full text-base hover:bg-ufsj-gray/10 disabled:opacity-40"
          >
            +
          </button>
          <span className="mx-1 h-4 w-px bg-ufsj-gray/30" aria-hidden="true" />
          <span className="px-2 tabular-nums" aria-live="polite">
            pág. {atual} / {doc.numPages}
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * Uma página: reserva o espaço de imediato e só desenha (canvas + texto) quando
 * chega perto da área visível, para PDFs longos não travarem a abertura.
 */
function Pagina({
  doc,
  numero,
  largura,
  proporcao,
}: {
  doc: PDFDocumentProxy;
  numero: number;
  largura: number;
  proporcao: number;
}) {
  const envoltRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const camadaRef = useRef<HTMLDivElement>(null);
  const [visivel, setVisivel] = useState(numero <= 2);
  const [altura, setAltura] = useState(Math.round(largura * proporcao));

  useEffect(() => {
    const el = envoltRef.current;
    if (!el || visivel) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) setVisivel(true);
      },
      { rootMargin: "600px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [visivel]);

  useEffect(() => {
    if (!visivel) return;
    let cancelado = false;
    let tarefa: RenderTask | null = null;
    let texto: TextLayer | null = null;

    (async () => {
      try {
        const pag = await doc.getPage(numero);
        if (cancelado) return;
        const escala = largura / pag.getViewport({ scale: 1 }).width;
        const dpr = window.devicePixelRatio || 1;
        const viewport = pag.getViewport({ scale: escala * dpr });

        const canvas = canvasRef.current;
        const camada = camadaRef.current;
        const envolt = envoltRef.current;
        if (!canvas || !camada || !envolt) return;

        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${largura}px`;
        canvas.style.height = `${Math.floor(viewport.height / dpr)}px`;
        setAltura(Math.floor(viewport.height / dpr));

        camada.replaceChildren();
        envolt.style.setProperty("--scale-factor", String(escala));
        envolt.style.setProperty("--total-scale-factor", String(escala));

        tarefa = pag.render({ canvas, viewport });
        await tarefa.promise;
        if (cancelado) return;

        const pdfjs = await import("pdfjs-dist");
        if (cancelado) return;
        texto = new pdfjs.TextLayer({
          textContentSource: pag.streamTextContent(),
          container: camada,
          viewport: pag.getViewport({ scale: escala }),
        });
        await texto.render();
      } catch {
        // Render cancelado (zoom/fechar no meio) ou documento já destruído.
      }
    })();

    return () => {
      cancelado = true;
      tarefa?.cancel();
      texto?.cancel();
    };
  }, [doc, numero, largura, visivel]);

  return (
    <div
      ref={envoltRef}
      data-pagina={numero}
      className="relative bg-white shadow"
      style={{ width: largura, height: altura }}
    >
      <canvas ref={canvasRef} className="block" />
      <div ref={camadaRef} className="textLayer" />
    </div>
  );
}
