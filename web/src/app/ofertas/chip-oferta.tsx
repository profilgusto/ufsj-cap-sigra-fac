"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { definirOferta } from "./actions";

const CLASSE = {
  true: "bg-green-100 text-green-800 dark:bg-green-400/15 dark:text-green-300",
  false: "bg-ufsj-red/10 text-ufsj-red dark:bg-ufsj-red/25 dark:text-accent",
} as const;

const ROTULO = { true: "ofertada", false: "não ofertada" } as const;

/**
 * Chip de oferta da disciplina no semestre. Ao clicar, revela os dois chips
 * possíveis; escolher o outro grava a mudança (cria/remove a oferta).
 */
export function ChipOferta({
  disciplinaId,
  semestreId,
  ofertaId,
  ofertada,
  editavel,
}: {
  disciplinaId: string;
  semestreId: string;
  /** Oferta (turma) da linha; null quando a disciplina não é ofertada. */
  ofertaId: string | null;
  ofertada: boolean;
  /** Só no modo "Alterar Oferta": fora dele o chip é apenas informativo. */
  editavel: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const raiz = useRef<HTMLDivElement>(null);

  // Clicar fora ou teclar Esc recolhe o seletor.
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      if (!raiz.current?.contains(e.target as Node)) setAberto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAberto(false);
    };
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", tecla);
    };
  }, [aberto]);

  function escolher(valor: boolean) {
    setAberto(false);
    if (valor === ofertada) return;
    setErro(null);
    iniciar(async () => {
      const r = await definirOferta(
        disciplinaId,
        semestreId,
        valor,
        ofertaId ?? undefined,
      );
      if (r.error) setErro(r.error);
    });
  }

  const chip = (valor: boolean, aoClicar: () => void, atual: boolean) => (
    <button
      type="button"
      onClick={aoClicar}
      disabled={pendente}
      aria-pressed={atual}
      className={`rounded-full px-3 py-1 font-medium whitespace-nowrap disabled:opacity-60 ${CLASSE[`${valor}`]} ${
        atual ? "ring-1 ring-current" : "hover:brightness-95"
      }`}
    >
      {ROTULO[`${valor}`]}
    </button>
  );

  if (!editavel) {
    return (
      <span
        className={`inline-block rounded-full px-3 py-1 font-medium whitespace-nowrap ${CLASSE[`${ofertada}`]}`}
      >
        {ROTULO[`${ofertada}`]}
      </span>
    );
  }

  return (
    <div ref={raiz} className="flex flex-wrap items-center justify-center gap-1.5">
      {aberto ? (
        <>
          {chip(true, () => escolher(true), ofertada)}
          {chip(false, () => escolher(false), !ofertada)}
        </>
      ) : (
        chip(ofertada, () => setAberto(true), false)
      )}
      {erro && (
        <span role="alert" className="w-full text-xs text-accent">
          {erro}
        </span>
      )}
    </div>
  );
}
