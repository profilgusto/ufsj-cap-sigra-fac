"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";

/**
 * "Um campo por vez" no modo Editar das tabelas (professores, alunos,
 * usuários). Guarda qual célula está em edição num pequeno store externo:
 * abrir uma célula fecha a anterior, que volta ao estado de visualização
 * (descartando o rascunho — por isso ela some da contagem de "alterações não
 * salvas" da barra).
 */
let ativoId: string | null = null;
const listeners = new Set<() => void>();

function definir(id: string | null) {
  if (ativoId === id) return;
  ativoId = id;
  for (const l of listeners) l();
}

function subscribe(callback: () => void) {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

/**
 * Controle da edição de UMA célula, identificada por `id` (único na página).
 * `ativo` é verdadeiro só enquanto esta é a célula em edição.
 */
export function useEdicaoUnica(id: string) {
  const ativo = useSyncExternalStore(
    subscribe,
    () => ativoId === id,
    () => false,
  );
  const abrir = useCallback(() => definir(id), [id]);
  const fechar = useCallback(() => {
    if (ativoId === id) definir(null);
  }, [id]);
  // Célula desmontada (ex.: saiu do modo Editar): libera a vez.
  useEffect(
    () => () => {
      if (ativoId === id) definir(null);
    },
    [id],
  );
  return { ativo, abrir, fechar };
}
