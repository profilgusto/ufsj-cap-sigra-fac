"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { excluirUsuario } from "./actions";
import { classesBotao } from "@/components/botao";

/**
 * Menu de ações (kebab) de uma linha de usuário. Abre um menu suspenso com
 * "Excluir conta", que pede confirmação antes de disparar a exclusão
 * definitiva — após ela o usuário deixa de aparecer na tabela.
 *
 * O menu é renderizado num portal com posição `fixed` para não ser recortado
 * pelo `overflow` do container da tabela.
 */
export function AcoesUsuario({
  usuarioId,
  nome,
}: {
  usuarioId: string;
  nome: string;
}) {
  const [aberto, setAberto] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  const botaoRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const fechar = useCallback(() => {
    setAberto(false);
    setConfirmando(false);
    setErro(null);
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

  const confirmarExclusao = () => {
    setErro(null);
    iniciar(async () => {
      const r = await excluirUsuario(usuarioId);
      if (r?.error) setErro(r.error);
      else fechar();
    });
  };

  return (
    <>
      <button
        ref={botaoRef}
        type="button"
        onClick={() => (aberto ? fechar() : abrir())}
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-label={`Ações de ${nome}`}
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
                Excluir conta
              </button>
            ) : (
              <div className="p-3">
                <p className="text-ink">
                  Excluir a conta de{" "}
                  <span className="font-medium">{nome}</span>? Esta ação é
                  permanente.
                </p>
                {erro && <p className="mt-2 text-xs text-accent">{erro}</p>}
                <div className="mt-3 flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={pendente}
                    onClick={() => setConfirmando(false)}
                    className={classesBotao({ tamanho: "xs" })}
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={pendente}
                    onClick={confirmarExclusao}
                    className={classesBotao({ tom: "critico", tamanho: "xs" })}
                  >
                    {pendente ? "Excluindo…" : "Excluir"}
                  </button>
                </div>
              </div>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
