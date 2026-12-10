"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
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
 * Liga e desliga direto, sem confirmação. Quando ligado, o botão fica "aceso"
 * (fundo claro).
 */
export function EditModeToggle() {
  const { enabled, toggle } = useEditMode();

  function aoClicar() {
    // Com alterações não salvas (ex.: atribuições de análise), só avisa ao desligar.
    if (enabled && bloquearSePendente()) return;
    toggle();
  }

  return (
    <>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label="Modo edição"
        data-dica={enabled ? "Modo edição ativado" : "Ativar modo edição"}
        onClick={aoClicar}
        className={`grid h-9 w-9 sm:h-8 sm:w-8 place-items-center rounded-md transition ${
          enabled
            ? "bg-ufsj-white text-ufsj-red"
            : "text-ufsj-white/90 hover:bg-ufsj-white/15"
        }`}
      >
        <EditIcon />
      </button>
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
