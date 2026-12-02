"use client";

import { useActionState, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { reinicializarPreenchimento } from "./actions";
import { classesBotao } from "@/components/botao";

/**
 * Menu de ações (kebab) de uma linha de plano, exibido na coluna "Opções" do
 * modo edição. Hoje traz apenas "Reinicializar preenchimento", que zera o
 * conteúdo e apaga os PDFs da oferta.
 *
 * O menu é renderizado num portal com posição `fixed` para não ser recortado
 * pelo `overflow` do container da tabela.
 *
 * Por ser destrutiva, a ação passa por um modal sobreposto de confirmação —
 * como em `AcoesTodosPlanos`, mas com uma etapa só: aqui o estrago se limita a
 * uma disciplina.
 */
export function AcoesPlano({
  ofertaId,
  nome,
}: {
  ofertaId: string;
  nome: string;
}) {
  const [aberto, setAberto] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  const botaoRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [estado, reinicializar, reinicializando] = useActionState(
    reinicializarPreenchimento.bind(null, ofertaId),
    null,
  );

  const fechar = useCallback(() => setAberto(false), []);

  const abrir = useCallback(() => {
    const r = botaoRef.current?.getBoundingClientRect();
    if (!r) return;
    setPos({ top: r.bottom + 4, right: window.innerWidth - r.right });
    setAberto(true);
  }, []);

  // Fecha o modal assim que a reinicialização conclui.
  useEffect(() => {
    if (estado && "ok" in estado) setConfirmando(false);
  }, [estado]);

  // Esc fecha o modal (enquanto a action não está em andamento).
  useEffect(() => {
    if (!confirmando) return;
    function aoTeclar(e: KeyboardEvent) {
      if (e.key === "Escape" && !reinicializando) setConfirmando(false);
    }
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [confirmando, reinicializando]);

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

  return (
    <>
      <button
        ref={botaoRef}
        type="button"
        onClick={() => (aberto ? fechar() : abrir())}
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-label={`Opções de ${nome}`}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ufsj-gray hover:bg-ufsj-gray/10 hover:text-ink"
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
            className="z-50 w-72 overflow-hidden rounded-lg border border-ufsj-gray/30 bg-card text-left text-sm shadow-lg"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                fechar();
                setConfirmando(true);
              }}
              className="block w-full px-4 py-2.5 text-left text-accent hover:bg-ufsj-red/10"
            >
              Reinicializar preenchimento
            </button>
          </div>,
          document.body,
        )}

      {confirmando &&
        createPortal(
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-ufsj-gray/40 p-4 backdrop-blur-sm"
            onClick={() => {
              if (!reinicializando) setConfirmando(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Reinicializar preenchimento de ${nome}`}
              className="w-full max-w-md rounded-lg border border-ufsj-gray/30 bg-card p-6 text-left text-sm font-normal normal-case tracking-normal text-ink shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-lg font-bold text-accent">
                Reinicializar preenchimento?
              </h3>
              <p className="mt-3 leading-relaxed text-ink/80">
                Reinicializar o preenchimento de <strong>{nome}</strong>? Isso
                apaga o conteúdo digitado pelo docente e os PDFs gerados, e é{" "}
                <strong>irreversível</strong>.
              </p>
              {estado && "error" in estado && (
                <p className="mt-3 text-accent">{estado.error}</p>
              )}
              <div className="mt-6 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setConfirmando(false)}
                  disabled={reinicializando}
                  className={classesBotao({ tamanho: "md" })}
                >
                  Cancelar
                </button>
                <form action={reinicializar}>
                  <button
                    type="submit"
                    disabled={reinicializando}
                    className={classesBotao({ tom: "critico", tamanho: "md" })}
                  >
                    {reinicializando ? "Reinicializando…" : "Reinicializar"}
                  </button>
                </form>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
