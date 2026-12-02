"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useEditMode } from "@/components/edit-mode";
import { removerSolicitacao } from "./actions";
import { classesBotao } from "@/components/botao";

/**
 * Menu de ações (kebab) de uma linha de solicitação. Abre um menu suspenso
 * com "Deletar", que pede confirmação antes de disparar a exclusão.
 *
 * O menu é renderizado num portal com posição `fixed` para não ser recortado
 * pelo `overflow` do container da tabela.
 */
export function AcoesSolicitacao({
  solicitacaoId,
  protocolo,
  nomeCompleto,
}: {
  solicitacaoId: string;
  protocolo: string;
  nomeCompleto: string;
}) {
  const { enabled } = useEditMode();
  const [aberto, setAberto] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  const botaoRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const fechar = useCallback(() => {
    setAberto(false);
    setConfirmando(false);
  }, []);

  const abrir = useCallback(() => {
    const r = botaoRef.current?.getBoundingClientRect();
    if (!r) return;
    setPos({ top: r.bottom + 4, right: window.innerWidth - r.right });
    setAberto(true);
  }, []);

  // Fecha ao clicar fora, teclar Esc ou rolar/redimensionar a janela.
  useEffect(() => {
    if (!aberto) return;
    function aoClicarFora(e: MouseEvent) {
      const alvo = e.target as Node;
      if (
        !botaoRef.current?.contains(alvo) &&
        !menuRef.current?.contains(alvo)
      ) {
        fechar();
      }
    }
    function aoTeclar(e: KeyboardEvent) {
      if (e.key === "Escape") fechar();
    }
    document.addEventListener("mousedown", aoClicarFora);
    document.addEventListener("keydown", aoTeclar);
    window.addEventListener("scroll", fechar, true);
    window.addEventListener("resize", fechar);
    return () => {
      document.removeEventListener("mousedown", aoClicarFora);
      document.removeEventListener("keydown", aoTeclar);
      window.removeEventListener("scroll", fechar, true);
      window.removeEventListener("resize", fechar);
    };
  }, [aberto, fechar]);

  // Fora do modo edição, a linha não exibe ações.
  if (!enabled) return null;

  return (
    <>
      <button
        ref={botaoRef}
        type="button"
        onClick={() => (aberto ? fechar() : abrir())}
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-label={`Ações da solicitação ${protocolo}`}
        className="flex h-8 w-8 items-center justify-center rounded-full text-ufsj-gray hover:bg-ufsj-gray/10 hover:text-ink"
      >
        <svg width="18" height="18" viewBox="0 0 20 20" fill="currentColor" aria-hidden>
          <circle cx="10" cy="4" r="1.7" />
          <circle cx="10" cy="10" r="1.7" />
          <circle cx="10" cy="16" r="1.7" />
        </svg>
      </button>

      {aberto &&
        pos &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{ position: "fixed", top: pos.top, right: pos.right }}
            className="z-50 w-64 overflow-hidden rounded-lg border border-ufsj-gray/30 bg-card text-left text-sm shadow-lg"
          >
            {!confirmando ? (
              <button
                type="button"
                role="menuitem"
                onClick={() => setConfirmando(true)}
                className="block w-full px-4 py-2.5 text-left text-accent hover:bg-ufsj-red/10"
              >
                Deletar
              </button>
            ) : (
              <div className="p-3">
                <p className="text-ink">
                  Deletar a solicitação de{" "}
                  <span className="font-medium">{nomeCompleto}</span>{" "}
                  (protocolo <span className="font-mono text-xs">{protocolo}</span>)?
                  Esta ação não pode ser desfeita.
                </p>
                <div className="mt-3 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmando(false)}
                    className={classesBotao({ tamanho: "xs" })}
                  >
                    Cancelar
                  </button>
                  <form action={removerSolicitacao.bind(null, solicitacaoId)}>
                    <button
                      type="submit"
                      className={classesBotao({ tom: "critico", tamanho: "xs" })}
                    >
                      Deletar
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
