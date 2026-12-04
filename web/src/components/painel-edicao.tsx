"use client";

import {
  createContext,
  useContext,
  useState,
  type ReactNode,
} from "react";
import { BarraModoEdicao } from "@/components/barra-modo-edicao";
import { EditIcon } from "@/components/edit-mode";

const PainelContext = createContext<{
  /** Modo edição deste bloco ligado? */
  editando: boolean;
  /** Desliga o modo edição do bloco. */
  fechar: () => void;
  /**
   * Funcionalidade de edição ativa no bloco (ex.: "edicao" = campos da tabela
   * editáveis). Zera ao ligar/desligar o modo edição.
   */
  modo: string | null;
  setModo: (modo: string | null) => void;
} | null>(null);

/** Estado de edição do `PainelEdicao` que contém o componente. */
export function usePainelEdicao() {
  const ctx = useContext(PainelContext);
  if (!ctx) throw new Error("usePainelEdicao fora de PainelEdicao");
  return ctx;
}

/**
 * Bloco de funcionalidade com modo edição próprio (independente da topbar e dos
 * demais blocos): título com um lápis na ponta direita da linha; ao ligá-lo,
 * expande entre o título e o conteúdo uma subbar "Modo edição".
 *
 * A subbar é a padrão (com `descricao`) ou, em `barra`, uma personalizada — que
 * lê o estado com `usePainelEdicao` e se renderiza com `BarraModoEdicao`
 * (`aberto={editando}`, `compacta`). O conteúdo (`children`) também lê o estado
 * para liberar as ações de escrita só no modo edição.
 */
export function PainelEdicao({
  titulo,
  podeEditar = true,
  descricao,
  barra,
  children,
}: {
  titulo: string;
  podeEditar?: boolean;
  /** Orientação exibida na subbar padrão. */
  descricao?: ReactNode;
  /** Subbar personalizada, no lugar da padrão. */
  barra?: ReactNode;
  children: ReactNode;
}) {
  const [editando, setEditando] = useState(false);
  const [modo, setModo] = useState<string | null>(null);

  function alternar() {
    setModo(null);
    setEditando((v) => !v);
  }

  return (
    <PainelContext.Provider
      value={{
        editando,
        fechar: () => {
          setModo(null);
          setEditando(false);
        },
        modo,
        setModo,
      }}
    >
      <div className="rounded-lg border border-ufsj-gray/30 p-5">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-semibold">{titulo}</h2>
          {podeEditar && (
            <button
              type="button"
              role="switch"
              aria-checked={editando}
              aria-label={`Modo edição: ${titulo}`}
              title={editando ? "Fechar modo edição" : "Ativar modo edição"}
              onClick={alternar}
              className={`ml-auto grid h-9 w-9 place-items-center rounded-md border transition ${
                editando
                  ? "border-ufsj-red bg-ufsj-red text-ufsj-white"
                  : "border-transparent text-ufsj-gray hover:text-accent"
              }`}
            >
              <EditIcon />
            </button>
          )}
        </div>
        {podeEditar && (
          // A subbar fechada tem altura zero: sem margem nela, o vazio entre o
          // título e o conteúdo não dobra.
          <div className={editando ? "mt-3" : ""}>
            {barra ?? (
              <BarraModoEdicao
                podeEditar
                compacta
                aberto={editando}
                onFechar={() => {
                  setModo(null);
                  setEditando(false);
                }}
                descricao={descricao}
              />
            )}
          </div>
        )}
        <div className="mt-3 space-y-4">{children}</div>
      </div>
    </PainelContext.Provider>
  );
}
