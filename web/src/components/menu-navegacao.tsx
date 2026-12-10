"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { GrupoNavegacao } from "@/lib/navegacao";

/**
 * Menu de navegação do celular (visível só abaixo de `sm`): botão "hambúrguer"
 * na topbar que abre um painel com os atalhos do FAC, os mesmos do rodapé,
 * para não ser preciso voltar ao Início ou rolar até o fim da página.
 */
export function MenuNavegacao({ grupos }: { grupos: GrupoNavegacao[] }) {
  const [aberto, setAberto] = useState(false);
  const raizRef = useRef<HTMLDivElement>(null);
  const fechar = useCallback(() => setAberto(false), []);

  useEffect(() => {
    if (!aberto) return;
    function aoClicarFora(e: MouseEvent | TouchEvent) {
      if (!raizRef.current?.contains(e.target as Node)) fechar();
    }
    function aoTeclar(e: KeyboardEvent) {
      if (e.key === "Escape") fechar();
    }
    document.addEventListener("mousedown", aoClicarFora);
    document.addEventListener("touchstart", aoClicarFora);
    document.addEventListener("keydown", aoTeclar);
    return () => {
      document.removeEventListener("mousedown", aoClicarFora);
      document.removeEventListener("touchstart", aoClicarFora);
      document.removeEventListener("keydown", aoTeclar);
    };
  }, [aberto, fechar]);

  return (
    <div ref={raizRef} className="sm:hidden">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-label="Menu de navegação"
        data-dica="Navegação"
        className="grid h-9 w-9 sm:h-8 sm:w-8 place-items-center rounded-md text-ufsj-white/90 transition hover:bg-ufsj-white/15"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          aria-hidden
        >
          {aberto ? (
            <path d="M6 6l12 12M18 6 6 18" />
          ) : (
            <path d="M4 7h16M4 12h16M4 17h16" />
          )}
        </svg>
      </button>

      {aberto && (
        <nav
          aria-label="Navegação do FAC"
          className="fixed inset-x-3 z-50 mt-2 max-h-[70vh] overflow-y-auto rounded-lg border border-ufsj-gray/30 bg-card py-1.5 text-left text-sm text-ink shadow-lg"
        >
          <Link
            href="/inicio"
            onClick={fechar}
            className="block px-4 py-3 font-medium hover:bg-ufsj-gray/10"
          >
            Início
          </Link>
          {grupos.map((g) => (
            <div key={g.id} className="border-t border-ufsj-gray/20 py-1.5">
              <p className="px-4 pb-1 pt-1 text-xs font-semibold uppercase tracking-wide text-ufsj-gray">
                {g.titulo}
              </p>
              {g.itens.map((i) => (
                <Link
                  key={i.href}
                  href={i.href}
                  onClick={fechar}
                  className="block px-4 py-3 hover:bg-ufsj-gray/10"
                >
                  {i.rotulo}
                </Link>
              ))}
            </div>
          ))}
        </nav>
      )}
    </div>
  );
}
