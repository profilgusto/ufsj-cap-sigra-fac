"use client";

import { useCallback, useState } from "react";
import { useSearchParams } from "next/navigation";

/**
 * Estado do campo de busca espelhado na URL (`?q=`), para a busca poder ser
 * compartilhada, recarregada e restaurada ao voltar. Usa `replaceState` (a API
 * nativa integrada ao router do Next): a URL muda sem nova requisição e sem
 * empilhar histórico a cada tecla. Demais parâmetros e o hash são preservados.
 */
export function useBuscaUrl(chave = "q"): [string, (valor: string) => void] {
  const inicial = useSearchParams().get(chave) ?? "";
  const [busca, setBuscaEstado] = useState(inicial);

  const setBusca = useCallback(
    (valor: string) => {
      setBuscaEstado(valor);
      const url = new URL(window.location.href);
      if (valor.trim() === "") url.searchParams.delete(chave);
      else url.searchParams.set(chave, valor);
      window.history.replaceState(
        window.history.state,
        "",
        `${url.pathname}${url.search}${url.hash}`,
      );
    },
    [chave],
  );

  return [busca, setBusca];
}
