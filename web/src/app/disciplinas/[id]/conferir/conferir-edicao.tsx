"use client";

import { createContext, useContext, useState } from "react";
import { classesBotao } from "@/components/botao";

type EdicaoCtx = { editando: boolean; setEditando: (v: boolean) => void };

const Ctx = createContext<EdicaoCtx | null>(null);

/**
 * Compartilha o estado "modo de edição" entre o botão do cabeçalho e o painel
 * direito da tela de conferência. Ambos vivem em ramos diferentes da árvore,
 * então o estado sobe para um provider comum.
 */
export function EdicaoProvider({ children }: { children: React.ReactNode }) {
  const [editando, setEditando] = useState(false);
  return <Ctx.Provider value={{ editando, setEditando }}>{children}</Ctx.Provider>;
}

export function useEdicao(): EdicaoCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useEdicao usado fora do EdicaoProvider");
  return ctx;
}

/** Botão do cabeçalho que alterna a visão entre leitura e edição. */
export function EditarBotao() {
  const { editando, setEditando } = useEdicao();
  return (
    <button
      type="button"
      onClick={() => setEditando(!editando)}
      data-descartar={editando ? "" : undefined}
      className={classesBotao({ tamanho: "xs", tom: "atencao-hover" })}
    >
      {editando ? "cancelar edição" : "editar extração"}
    </button>
  );
}
