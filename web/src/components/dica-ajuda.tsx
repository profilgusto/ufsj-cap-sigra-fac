"use client";

import { useState, type ReactNode } from "react";
import { Colapsavel } from "@/components/barra-modo-edicao";

/**
 * Botão-ícone "?" que fica ao lado do título de uma ferramenta: ligado, ele se
 * colore e o texto de ajuda aparece abaixo do título; clicar de novo recolhe.
 */
export function BotaoAjuda({
  aberto,
  onClick,
  rotulo = "Como usar",
}: {
  aberto: boolean;
  onClick: () => void;
  rotulo?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={aberto}
      aria-label={rotulo}
      title={rotulo}
      className={`grid size-5 shrink-0 place-items-center rounded-full border text-xs font-bold leading-none transition-colors ${
        aberto
          ? "border-ufsj-red dark:border-accent text-accent"
          : "border-ufsj-gray/60 text-ufsj-gray hover:border-ufsj-red hover:text-accent"
      }`}
    >
      ?
    </button>
  );
}

/** Estado + texto de ajuda recolhível, para quem monta o próprio cabeçalho. */
export function useAjuda() {
  const [aberta, setAberta] = useState(false);
  return { aberta, alternar: () => setAberta((v) => !v), fechar: () => setAberta(false) };
}

/**
 * Cabeçalho padrão dos painéis das subbars: título + "?" (que expande a dica
 * abaixo do título) + `acoes` (botões de sub-ferramentas) e, à direita,
 * `direita` (normalmente o botão de fechar). Sem `ajuda`, não há "?".
 */
export function CabecalhoPainel({
  titulo,
  ajuda,
  acoes,
  direita,
}: {
  titulo: ReactNode;
  ajuda?: ReactNode;
  acoes?: ReactNode;
  direita?: ReactNode;
}) {
  const a = useAjuda();
  return (
    <>
      <div className="flex items-center gap-2 pt-2 pb-1.5">
        <h2 className="text-base font-semibold text-ink">{titulo}</h2>
        {ajuda && <BotaoAjuda aberto={a.aberta} onClick={a.alternar} />}
        {acoes && <div className="ml-2 flex items-center gap-2">{acoes}</div>}
        {direita && <div className="ml-auto">{direita}</div>}
      </div>
      {ajuda && (
        <TextoAjuda aberta={a.aberta}>
          <p className="pb-2">{ajuda}</p>
        </TextoAjuda>
      )}
    </>
  );
}

/** Texto de ajuda que expande/recolhe com animação de altura. */
export function TextoAjuda({
  aberta,
  children,
  className = "",
}: {
  aberta: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Colapsavel aberto={aberta}>
      <div className={`text-sm text-ufsj-gray ${className}`}>{children}</div>
    </Colapsavel>
  );
}
