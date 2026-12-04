"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { Botao } from "@/components/botao";
import { bloquearSePendente } from "@/components/guarda-alteracoes";

/**
 * "Modo edição" global. Quando ligado, revela as ações destrutivas/de escrita
 * (remover professor, adicionar/remover disciplina lecionada). O estado vive
 * num pequeno store externo respaldado por localStorage — assim sobrevive a
 * navegações/recargas e mantém todos os consumidores em sincronia (inclusive
 * entre abas, via evento `storage`).
 */
const STORAGE_KEY = "fac:modo-edicao";
const listeners = new Set<() => void>();

function getSnapshot() {
  return (
    typeof window !== "undefined" &&
    window.localStorage.getItem(STORAGE_KEY) === "1"
  );
}

function getServerSnapshot() {
  return false;
}

function subscribe(callback: () => void) {
  listeners.add(callback);
  window.addEventListener("storage", callback);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", callback);
  };
}

function setModoEdicao(enabled: boolean) {
  window.localStorage.setItem(STORAGE_KEY, enabled ? "1" : "0");
  // O evento `storage` não dispara na própria aba: notificamos manualmente.
  for (const l of listeners) l();
}

export function useEditMode() {
  const enabled = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );
  const toggle = useCallback(() => setModoEdicao(!getSnapshot()), []);
  return { enabled, toggle };
}

/**
 * Desliga o modo edição ao montar. Assim, cada visita à página começa com a
 * edição desabilitada: se a pessoa habilitar e navegar para outro lugar, ao
 * voltar a edição estará novamente desligada.
 */
export function useResetEditModeOnMount() {
  useEffect(() => {
    setModoEdicao(false);
  }, []);
}

/**
 * Botão quadrado do modo edição na barra vermelha (mesmo estilo do tema/usuário).
 * Ligar exige confirmação num popover ancorado ao botão (como os menus kebab);
 * desligar é imediato. Quando ligado, o botão fica "aceso" (fundo claro).
 */
export function EditModeToggle() {
  const { enabled, toggle } = useEditMode();
  const [confirmando, setConfirmando] = useState(false);
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  const botaoRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const fechar = useCallback(() => setConfirmando(false), []);

  function aoClicar() {
    // Ligado → desliga direto. Desligado → pede confirmação junto ao botão.
    if (enabled) {
      // Com alterações não salvas (ex.: atribuições de análise), só avisa.
      if (bloquearSePendente()) return;
      toggle();
      return;
    }
    const r = botaoRef.current?.getBoundingClientRect();
    if (!r) return;
    // `right` limitado para o balão (w-64 = 256px) caber inteiro na tela:
    // em telas estreitas o botão fica longe da borda direita.
    const direitaMax = Math.max(8, window.innerWidth - 256 - 8);
    setPos({
      top: r.bottom + 6,
      right: Math.min(window.innerWidth - r.right, direitaMax),
    });
    setConfirmando(true);
  }

  function confirmar() {
    toggle();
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
  }, [confirmando, fechar]);

  return (
    <>
      <button
        ref={botaoRef}
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label="Modo edição"
        title={enabled ? "Modo edição ativado" : "Ativar modo edição"}
        onClick={aoClicar}
        className={`grid h-11 w-11 sm:h-9 sm:w-9 place-items-center rounded-md transition ${
          enabled
            ? "bg-ufsj-white text-ufsj-red"
            : "text-ufsj-white/90 hover:bg-ufsj-white/15"
        }`}
      >
        <EditIcon />
      </button>

      {confirmando &&
        pos &&
        createPortal(
          <div
            ref={popoverRef}
            style={{ position: "fixed", top: pos.top, right: pos.right }}
            className="z-50 w-64 rounded-lg border border-ufsj-gray/30 bg-card p-3 text-left text-sm text-ink shadow-lg"
          >
            <p>Ativar o modo edição? Ele revela as ações de escrita e remoção.</p>
            <div className="mt-3 flex justify-end gap-2">
              <Botao onClick={fechar} tamanho="xs">
                Cancelar
              </Botao>
              <Botao onClick={confirmar} tom="critico" tamanho="xs">
                Ativar
              </Botao>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

/** Lápis: alude a "modo edição / super usuário". */
export function EditIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
    </svg>
  );
}
