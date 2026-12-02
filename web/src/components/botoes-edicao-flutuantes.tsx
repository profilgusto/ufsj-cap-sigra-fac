"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  type ReactNode,
} from "react";

const MARGEM = 8; // folga mínima até a borda da viewport, em px
const FOLGA = 4; // distância entre o campo e os botões, em px

/**
 * Botões "Salvar" / "Descartar" de uma célula em edição, suspensos ACIMA e à
 * direita do campo (o pai precisa ser `relative`). Respeita a viewport: se
 * não houver espaço acima, passa para baixo do campo; e desliza na horizontal
 * para não ultrapassar as bordas esquerda/direita. O posicionamento é
 * recalculado ao rolar ou redimensionar a janela.
 */
export function BotoesEdicaoFlutuantes({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  // Imperativo (sem estado): medir e aplicar a cada render e a cada rolagem
  // evita re-renderizações e piscadas.
  const posicionar = useCallback(() => {
    const el = ref.current;
    const campo = el?.parentElement;
    if (!el || !campo) return;
    const r = campo.getBoundingClientRect();
    const w = el.offsetWidth;
    const h = el.offsetHeight;

    const abaixo = r.top - h - FOLGA < MARGEM;
    if (abaixo) {
      el.style.top = "100%";
      el.style.bottom = "auto";
      el.style.marginTop = `${FOLGA}px`;
      el.style.marginBottom = "0";
    } else {
      el.style.top = "auto";
      el.style.bottom = "100%";
      el.style.marginTop = "0";
      el.style.marginBottom = `${FOLGA}px`;
    }

    // Alinhado à direita do campo; desliza se sair da viewport.
    let dx = 0;
    if (r.right > window.innerWidth - MARGEM) {
      dx = window.innerWidth - MARGEM - r.right;
    } else if (r.right - w < MARGEM) {
      dx = MARGEM - (r.right - w);
    }
    el.style.transform = dx ? `translateX(${dx}px)` : "";
  }, []);

  // Sem lista de dependências: reposiciona a cada render (o conteúdo, e com
  // ele a largura, pode mudar, ex.: "Salvar" → "Salvando…").
  useLayoutEffect(() => posicionar());

  useEffect(() => {
    window.addEventListener("scroll", posicionar, true);
    window.addEventListener("resize", posicionar);
    return () => {
      window.removeEventListener("scroll", posicionar, true);
      window.removeEventListener("resize", posicionar);
    };
  }, [posicionar]);

  return (
    <div
      ref={ref}
      role="group"
      aria-label="Salvar ou descartar"
      className="absolute bottom-full right-0 z-20 flex gap-1 rounded-md border border-ufsj-gray/30 bg-card p-1 shadow-lg"
    >
      {children}
    </div>
  );
}
