"use client";

import { useSyncExternalStore } from "react";

type Tema = "light" | "dark";

const ouvintes = new Set<() => void>();

function assinar(ouvinte: () => void) {
  ouvintes.add(ouvinte);
  return () => ouvintes.delete(ouvinte);
}

// Lê o que o script inline em `layout.tsx` já aplicou ao <html> (evita flash).
function obterTema(): Tema {
  return document.documentElement.getAttribute("data-theme") === "dark"
    ? "dark"
    : "light";
}

// No servidor não há <html data-theme>: renderiza vazio para não divergir da hidratação.
function obterTemaServidor(): Tema | null {
  return null;
}

/**
 * Alterna entre tema claro e escuro. A preferência é gravada em localStorage e
 * aplicada antes da pintura pelo script inline em `layout.tsx` (evita flash).
 */
export function ThemeToggle() {
  const tema = useSyncExternalStore(assinar, obterTema, obterTemaServidor);

  function alternar() {
    const proximo: Tema = tema === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", proximo);
    try {
      localStorage.setItem("tema", proximo);
    } catch {
      // localStorage indisponível (modo privado): ignora a persistência.
    }
    ouvintes.forEach((ouvinte) => ouvinte());
  }

  const escuro = tema === "dark";

  return (
    <button
      type="button"
      onClick={alternar}
      aria-label={escuro ? "Ativar tema claro" : "Ativar tema escuro"}
      data-dica={escuro ? "Tema claro" : "Tema escuro"}
      className="grid h-9 w-9 sm:h-8 sm:w-8 place-items-center rounded-md text-ufsj-white/90 transition hover:bg-ufsj-white/15"
    >
      {/* Antes da hidratação `tema` é null: renderiza vazio para não divergir. */}
      {tema === null ? null : escuro ? (
        <SunIcon />
      ) : (
        <MoonIcon />
      )}
    </button>
  );
}

function MoonIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    </svg>
  );
}

function SunIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}
