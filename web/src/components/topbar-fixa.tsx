"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Casca fixa (sticky) da topbar. Publica a altura atual em `--topbar-h` no
 * <html>, para que as subbars (que vêm depois da topbar no DOM) se fixem logo
 * abaixo dela, mesmo quando o cabeçalho quebra em mais linhas no celular.
 */
export function TopbarFixa({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const raiz = document.documentElement;
    const medir = () =>
      raiz.style.setProperty("--topbar-h", `${el.getBoundingClientRect().height}px`);
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => {
      obs.disconnect();
      raiz.style.removeProperty("--topbar-h");
    };
  }, []);

  return (
    <div ref={ref} className="sticky top-0 z-40">
      {children}
    </div>
  );
}
