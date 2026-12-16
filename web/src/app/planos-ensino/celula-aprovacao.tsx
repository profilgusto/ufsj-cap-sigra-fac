"use client";

import { useState, useTransition } from "react";
import { classesBotao } from "@/components/botao";
import { ModalConfirmacao } from "@/components/modal-confirmacao";
import { useToast } from "@/components/toast";
import type { StatusOferta } from "@/db/schema";
import { planoAprovado } from "@/lib/plano-status";
import { aprovarPlano } from "./actions";

const AVISO_NAO_VALIDADO =
  "Só planos já validados na análise podem ser aprovados.";

/**
 * Célula da coluna "Aprovação" (modo "Aprovação"): o plano validado ganha o
 * botão "Aprovar" (registro da aprovação em reunião de colegiado); o já aprovado
 * mostra o selo; os demais ainda não são aprováveis.
 */
export function CelulaAprovacao({
  ofertaId,
  componente,
  status,
}: {
  ofertaId: string;
  componente: string;
  status: StatusOferta;
}) {
  const [confirmando, setConfirmando] = useState(false);
  const [aprovando, iniciar] = useTransition();
  const { notificar, toast } = useToast();

  if (planoAprovado(status)) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-green-700 dark:text-green-300">
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="20 6 9 17 4 12" />
        </svg>
        Aprovado
      </span>
    );
  }

  if (status !== "finalizado") {
    return (
      <span className="text-xs text-ufsj-gray" title={AVISO_NAO_VALIDADO}>
        —
      </span>
    );
  }

  function aprovar() {
    setConfirmando(false);
    iniciar(async () => {
      const r = await aprovarPlano(ofertaId);
      if ("error" in r) notificar(r.error, "erro");
      else notificar(`Plano de ${componente} aprovado.`, "sucesso");
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setConfirmando(true)}
        disabled={aprovando}
        aria-busy={aprovando}
        aria-label={`Aprovar o plano de ${componente}`}
        className={classesBotao({ tom: "confirmar-hover", tamanho: "xs" })}
      >
        {aprovando ? "Aprovando…" : "Aprovar"}
      </button>
      {confirmando && (
        <ModalConfirmacao
          titulo="Aprovar o plano de ensino?"
          rotuloConfirmar="Aprovar"
          tomConfirmar="confirmar"
          onCancelar={() => setConfirmando(false)}
          onConfirmar={aprovar}
        >
          O plano de <strong>{componente}</strong> será marcado como aprovado
          (aprovação em reunião de colegiado). A partir daí o PDF oficial poderá
          ser baixado para assinatura.
        </ModalConfirmacao>
      )}
      {toast}
    </>
  );
}
