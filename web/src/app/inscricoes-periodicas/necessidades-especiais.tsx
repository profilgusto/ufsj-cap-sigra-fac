"use client";

import { useState } from "react";
import { alternarNecessidadesEspeciais } from "./actions";

/**
 * Checkbox discricionária da coordenação, salva a cada clique (mesmo padrão
 * otimista de `DisciplinasMatricula`). A propagação para as demais
 * solicitações do mesmo discente acontece no servidor (ver
 * `alternarNecessidadesEspeciais`) — aqui só reflete o estado desta.
 */
export function NecessidadesEspeciais({
  solicitacaoId,
  marcado: marcadoInicial,
}: {
  solicitacaoId: string;
  marcado: boolean;
}) {
  const [marcado, setMarcado] = useState(marcadoInicial);

  function alternar() {
    const proximo = !marcado;
    setMarcado(proximo);
    void alternarNecessidadesEspeciais(solicitacaoId, proximo);
  }

  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm text-ufsj-gray">
      <input
        type="checkbox"
        checked={marcado}
        onChange={alternar}
        className="h-4 w-4 flex-none accent-ufsj-red"
      />
      <span>O discente possui necessidades especiais?</span>
    </label>
  );
}
