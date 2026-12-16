"use client";

import type { StatusOferta } from "@/db/schema";
import { BotaoPlanoAssinado, type PlanoAssinadoInfo } from "./plano-assinado";

const AVISO_NAO_COLETADO =
  "Baixe o PDF do plano aprovado (modo “Baixar Aprovados em PDF”) antes de subir o assinado.";

/**
 * Célula da coluna "Plano assinado" (modo "Subir Plano Assinado"): só o plano já
 * coletado para assinatura aceita o arquivo assinado.
 */
export function CelulaAssinatura({
  ofertaId,
  componente,
  status,
  assinado,
  podeSubstituir,
}: {
  ofertaId: string;
  componente: string;
  status: StatusOferta;
  assinado: PlanoAssinadoInfo | null;
  /** A substituição do documento arquivado é restrita à coordenação do curso. */
  podeSubstituir: boolean;
}) {
  if (status !== "coletado_assinatura") {
    return (
      <span className="text-xs text-ufsj-gray" title={AVISO_NAO_COLETADO}>
        —
      </span>
    );
  }
  return (
    <BotaoPlanoAssinado
      ofertaId={ofertaId}
      componente={componente}
      assinado={assinado}
      podeSubstituir={podeSubstituir}
    />
  );
}
