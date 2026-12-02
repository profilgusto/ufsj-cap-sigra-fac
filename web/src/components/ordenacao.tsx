"use client";

import type { ReactNode } from "react";

export const DIRECOES = ["asc", "desc"] as const;
export type Dir = (typeof DIRECOES)[number];

/** Setinha vertical dupla de ordenação: esmaecida quando inativa, realçada e
 *  apontando no sentido da ordem quando é o campo ativo. */
export function SetaOrdem({ ativo, dir }: { ativo: boolean; dir: Dir }) {
  return (
    <svg
      width="8"
      height="12"
      viewBox="0 0 8 12"
      aria-hidden="true"
      className="flex-none"
    >
      <path
        d="M4 0 L8 5 H0 Z"
        className={
          ativo && dir === "asc" ? "fill-ufsj-red" : "fill-ufsj-gray/30"
        }
      />
      <path
        d="M4 12 L8 7 H0 Z"
        className={
          ativo && dir === "desc" ? "fill-ufsj-red" : "fill-ufsj-gray/30"
        }
      />
    </svg>
  );
}

/** Cabeçalho de coluna ordenável: o botão cobre o rótulo e a setinha, então
 *  clicar em qualquer ponto do título alterna a ordenação — um clique ordena
 *  de forma ascendente; outro clique no mesmo campo inverte para descendente. */
export function BotaoOrdenacao({
  children,
  ativo,
  dir,
  onClick,
}: {
  children: ReactNode;
  ativo: boolean;
  dir: Dir;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ativo ? `Ordenar (${dir})` : "Ordenar"}
      className="inline-flex items-center gap-1 text-left leading-none transition-colors hover:text-ufsj-red"
    >
      {children}
      <SetaOrdem ativo={ativo} dir={dir} />
    </button>
  );
}
