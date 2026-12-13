"use client";

import { useEffect, useId, useRef, useState } from "react";

/** Esconde o "x" nativo de `type="search"` (usamos o `BotaoLimparBusca`). */
const SEM_X_NATIVO =
  "[&::-webkit-search-cancel-button]:hidden [&::-webkit-search-cancel-button]:appearance-none";

/** "x" neutro discreto, sempre visível, que limpa o campo de busca. */
function BotaoLimparBusca({
  onLimpar,
  className = "",
}: {
  onLimpar: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label="Limpar busca"
      title="Limpar busca"
      // Evita tirar o foco do input (o campo expansível recolheria vazio).
      onMouseDown={(e) => e.preventDefault()}
      onClick={onLimpar}
      className={`grid size-6 shrink-0 place-items-center rounded text-ufsj-gray transition hover:bg-ufsj-gray/15 hover:text-ink ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        className="size-4"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.25}
        strokeLinecap="round"
        aria-hidden
      >
        <path d="M6 6l12 12M18 6 6 18" />
      </svg>
    </button>
  );
}

/**
 * Busca que começa como um botão-ícone de lupa e, ao clicar, expande na
 * horizontal até o campo de texto. Recolhe com Esc ou ao perder o foco com o
 * campo vazio (com texto digitado, fica aberta para não esconder um filtro
 * ativo).
 */
export function BuscaExpansivel({
  valor,
  onChange,
  rotulo,
  placeholder,
  larguraAberta = "w-80",
}: {
  valor: string;
  onChange: (v: string) => void;
  /** Texto de acessibilidade/dica do botão (ex.: "Buscar disciplina"). */
  rotulo: string;
  placeholder: string;
  /** Classe de largura do campo expandido. */
  larguraAberta?: string;
}) {
  const [aberta, setAberta] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const idCampo = useId();
  const expandida = aberta || valor !== "";

  useEffect(() => {
    if (aberta) inputRef.current?.focus();
  }, [aberta]);

  return (
    // Mesmo visual do chip "Filtros" (borda arredondada, lupa + "Busca"); ao
    // abrir, a própria borda cresce na horizontal e vira o campo de busca.
    <div
      className={`flex h-7 items-center overflow-hidden rounded-full border bg-transparent transition-[width,border-color] duration-200 ${
        expandida
          ? `${larguraAberta} max-w-full border-ufsj-gray focus-within:border-ink`
          : "w-[5.25rem] border-ufsj-gray/40 hover:border-ufsj-gray dark:border-ufsj-gray/60"
      }`}
    >
      <button
        type="button"
        aria-label={rotulo}
        title={rotulo}
        aria-expanded={expandida}
        onClick={() =>
          expandida ? inputRef.current?.focus() : setAberta(true)
        }
        className={`flex h-full shrink-0 items-center gap-1.5 pl-3 text-xs font-medium text-ufsj-gray transition hover:text-ink ${
          expandida ? "pr-1.5" : "pr-3"
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        {!expandida && "Busca"}
      </button>
      <input
        ref={inputRef}
        id={idCampo}
        name="q"
        aria-label={rotulo}
        type="search"
        value={valor}
        tabIndex={expandida ? 0 : -1}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => {
          if (valor === "") setAberta(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            onChange("");
            setAberta(false);
            e.currentTarget.blur();
          }
        }}
        placeholder={placeholder}
        className={`min-w-0 flex-1 bg-transparent pr-1 text-xs normal-case tracking-normal text-ink focus:outline-none ${SEM_X_NATIVO}`}
      />
      {expandida && (
        <BotaoLimparBusca
          className="mr-1.5"
          onLimpar={() => {
            onChange("");
            inputRef.current?.focus();
          }}
        />
      )}
    </div>
  );
}
