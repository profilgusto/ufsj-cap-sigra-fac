"use client";

import { useEffect, useState } from "react";
import { registrarPresenca } from "./actions";

/** Intervalo entre batimentos; a janela do servidor (75 s) tolera uma falha. */
const INTERVALO_MS = 30_000;

/**
 * Banner de edição simultânea: enquanto a página está aberta e visível, avisa
 * a cada 30 s que este docente está aqui e mostra se algum co-docente da
 * disciplina também está. Só informa — salvar continua valendo "o último
 * vence", então o aviso pede que combinem quem edita.
 */
export function AvisoCoedicao({ token }: { token: string }) {
  const [outros, setOutros] = useState<string[]>([]);

  useEffect(() => {
    let ativo = true;

    async function bater() {
      if (document.visibilityState !== "visible") return;
      const nomes = await registrarPresenca(token);
      if (ativo) setOutros(nomes);
    }

    bater();
    const id = setInterval(bater, INTERVALO_MS);
    // Ao voltar para a aba, atualiza na hora em vez de esperar o próximo ciclo.
    document.addEventListener("visibilitychange", bater);
    return () => {
      ativo = false;
      clearInterval(id);
      document.removeEventListener("visibilitychange", bater);
    };
  }, [token]);

  if (outros.length === 0) return null;

  return (
    <div
      role="alert"
      className="rounded border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200"
    >
      <p className="font-semibold">
        {outros.length > 1
          ? `${outros.join(", ")} também estão com este plano aberto agora.`
          : `${outros[0]} também está com este plano aberto agora.`}
      </p>
      <p className="mt-1 text-xs text-amber-800/80 dark:text-amber-200/70">
        O plano é único para a disciplina: se vocês salvarem ao mesmo tempo, o
        último salvamento sobrescreve o anterior. Combinem quem edita para não
        perder texto.
      </p>
    </div>
  );
}
