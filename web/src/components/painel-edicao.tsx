"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Botao } from "@/components/botao";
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

  // Ligar exige confirmação num popover ancorado ao lápis (como o modo edição da
  // topbar); desligar é imediato.
  const [confirmando, setConfirmando] = useState(false);
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  const botaoRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const fecharPopover = useCallback(() => setConfirmando(false), []);

  function alternar() {
    setModo(null);
    setEditando((v) => !v);
  }

  function aoClicarLapis() {
    if (editando) {
      alternar();
      return;
    }
    const r = botaoRef.current?.getBoundingClientRect();
    if (!r) return;
    const direitaMax = Math.max(8, window.innerWidth - 256 - 8);
    setPos({
      top: r.bottom + 6,
      right: Math.min(window.innerWidth - r.right, direitaMax),
    });
    setConfirmando(true);
  }

  function confirmar() {
    alternar();
    setConfirmando(false);
  }

  // Fecha ao clicar fora, teclar Esc ou rolar/redimensionar a janela.
  useEffect(() => {
    if (!confirmando) return;
    function aoClicarFora(e: MouseEvent) {
      const alvo = e.target as Node;
      if (
        !botaoRef.current?.contains(alvo) &&
        !popoverRef.current?.contains(alvo)
      ) {
        fecharPopover();
      }
    }
    function aoTeclar(e: KeyboardEvent) {
      if (e.key === "Escape") fecharPopover();
    }
    document.addEventListener("mousedown", aoClicarFora);
    document.addEventListener("keydown", aoTeclar);
    window.addEventListener("scroll", fecharPopover, true);
    window.addEventListener("resize", fecharPopover);
    return () => {
      document.removeEventListener("mousedown", aoClicarFora);
      document.removeEventListener("keydown", aoTeclar);
      window.removeEventListener("scroll", fecharPopover, true);
      window.removeEventListener("resize", fecharPopover);
    };
  }, [confirmando, fecharPopover]);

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
              ref={botaoRef}
              type="button"
              role="switch"
              aria-checked={editando}
              aria-label={`Modo edição: ${titulo}`}
              title={editando ? "Fechar modo edição" : "Ativar modo edição"}
              onClick={aoClicarLapis}
              className={`ml-auto grid h-11 w-11 sm:h-9 sm:w-9 place-items-center rounded-md border transition ${
                editando
                  ? "border-ufsj-red bg-ufsj-red text-ufsj-white"
                  : "border-transparent text-ufsj-gray hover:text-accent"
              }`}
            >
              <EditIcon />
            </button>
          )}
        </div>
        {confirmando &&
          pos &&
          createPortal(
            <div
              ref={popoverRef}
              style={{ position: "fixed", top: pos.top, right: pos.right }}
              className="z-50 w-64 rounded-lg border border-ufsj-gray/30 bg-card p-3 text-left text-sm text-ink shadow-lg"
            >
              <p>
                Ativar o modo edição de “{titulo}”? Ele revela as ações de
                escrita e remoção.
              </p>
              <div className="mt-3 flex justify-end gap-2">
                <Botao onClick={fecharPopover} tamanho="xs">
                  Cancelar
                </Botao>
                <Botao onClick={confirmar} tom="critico" tamanho="xs">
                  Ativar
                </Botao>
              </div>
            </div>,
            document.body,
          )}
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
