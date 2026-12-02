"use client";

import { useSyncExternalStore } from "react";

/**
 * `useState` respaldado por localStorage: o valor sobrevive a navegações e
 * recargas, de modo que a pessoa reencontra a tela como a deixou.
 *
 * Segue o mesmo desenho do modo edição (`edit-mode.tsx`): um store externo por
 * chave, lido via `useSyncExternalStore`. No servidor — e no render de
 * hidratação — vale sempre `inicial`, então o HTML bate; logo após hidratar, o
 * React repuxa o valor guardado. Abas abertas em paralelo ficam em sincronia
 * pelo evento `storage`.
 */
export function useEstadoPersistido<T>(
  chave: string,
  inicial: T,
  /** Descarta valores guardados que não sirvam mais (chave reaproveitada,
   *  opção removida numa versão anterior, storage adulterado). */
  valido?: (v: unknown) => boolean,
): [T, (valor: T | ((anterior: T) => T)) => void] {
  const guardado = useSyncExternalStore(
    (callback) => inscrever(chave, callback),
    () => ler(chave),
    () => undefined,
  );

  const valor =
    guardado !== undefined && (!valido || valido(guardado))
      ? (guardado as T)
      : inicial;

  function definir(proximo: T | ((anterior: T) => T)) {
    gravar(
      chave,
      typeof proximo === "function"
        ? (proximo as (anterior: T) => T)(valor)
        : proximo,
    );
  }

  return [valor, definir];
}

/** Predicado pronto para os estados que são um valor de um conjunto fixo. */
export function umDentre<T extends string>(
  valores: readonly T[],
): (v: unknown) => boolean {
  return (v) =>
    typeof v === "string" && (valores as readonly string[]).includes(v);
}

const listeners = new Map<string, Set<() => void>>();

function inscrever(chave: string, callback: () => void): () => void {
  const doChave = listeners.get(chave) ?? new Set();
  doChave.add(callback);
  listeners.set(chave, doChave);
  window.addEventListener("storage", callback);
  return () => {
    doChave.delete(callback);
    window.removeEventListener("storage", callback);
  };
}

// `useSyncExternalStore` exige um snapshot estável entre chamadas: sem este
// cache, cada leitura devolveria um objeto novo do JSON.parse e o React
// entraria em loop de re-render.
const cache = new Map<string, { bruto: string | null; valor: unknown }>();

// Espelho em memória, usado quando o localStorage não está disponível (modo
// privado): sem ele o estado ficaria congelado — clicar não mudaria nada.
const memoria = new Map<string, unknown>();

/** Lê e desserializa um valor; `undefined` se ausente, ilegível ou corrompido. */
function ler(chave: string): unknown {
  let bruto: string | null;
  try {
    bruto = window.localStorage.getItem(chave);
  } catch {
    return memoria.get(chave);
  }
  const anterior = cache.get(chave);
  if (anterior && anterior.bruto === bruto) return anterior.valor;

  let valor: unknown;
  try {
    valor = bruto === null ? undefined : JSON.parse(bruto);
  } catch {
    valor = undefined; // JSON inválido: trata como se não houvesse nada salvo.
  }
  cache.set(chave, { bruto, valor });
  return valor;
}

function gravar(chave: string, valor: unknown): void {
  memoria.set(chave, valor);
  try {
    window.localStorage.setItem(chave, JSON.stringify(valor));
  } catch {
    // Sem persistência disponível: segue só com o espelho em memória.
  }
  // O evento `storage` não dispara na própria aba: notificamos manualmente.
  for (const l of listeners.get(chave) ?? []) l();
}
