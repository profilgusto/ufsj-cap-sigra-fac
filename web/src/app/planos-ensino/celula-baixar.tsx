"use client";

import { useActionState, useEffect, useRef } from "react";
import { DicaHover } from "@/components/dica-hover";
import { useToast } from "@/components/toast";
import { baixarPlanoPdf } from "@/lib/baixar-plano-pdf";
import type { StatusOferta } from "@/db/schema";
import { coletarParaAssinatura, type ColetaEstado } from "./actions";

/** Botão-ícone discreto: sem borda em repouso, realce no hover (igual à coluna Link). */
const CLASSE_ICONE =
  "grid h-7 w-7 place-items-center rounded-md text-ufsj-gray transition-colors enabled:hover:bg-ufsj-gray/10 enabled:hover:text-accent disabled:pointer-events-none disabled:opacity-40";

/** Ícone de baixar (seta para uma bandeja). */
function IconeBaixar() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

const AVISO_NAO_FINALIZADO =
  "Só é possível baixar depois que o plano for aprovado (modo “Aprovação”).";

/**
 * Célula da coluna "Baixar PDF do Plano": um botão-ícone que baixa o PDF
 * oficial daquele plano e o marca como coletado para assinatura. Plano já
 * coletado apenas baixa de novo, sem mexer no status.
 *
 * A coleta muda o status da oferta e revalida a página, então o resultado da
 * ação e a nova árvore do servidor chegam no mesmo commit. Por isso o botão de
 * coleta e o de rebaixar moram no MESMO componente: ele permanece montado na
 * troca de status e o efeito que dispara o download (e o toast) chega a rodar.
 */
export function CelulaBaixar({
  ofertaId,
  componente,
  status,
}: {
  ofertaId: string;
  componente: string;
  status: StatusOferta;
}) {
  const [estado, acao, coletando] = useActionState<ColetaEstado, FormData>(
    coletarParaAssinatura.bind(null, ofertaId),
    null,
  );
  const { notificar, toast } = useToast();
  // Cada clique produz um objeto de estado novo; o ref garante que o download e
  // o aviso aconteçam uma vez por resposta, e não a cada render.
  const tratado = useRef<ColetaEstado>(null);

  useEffect(() => {
    if (!estado || estado === tratado.current) return;
    tratado.current = estado;
    if ("error" in estado) {
      notificar(estado.error, "erro");
      return;
    }
    baixarPlanoPdf(ofertaId);
    notificar(`Plano de ${componente} coletado para assinatura.`, "sucesso");
  }, [estado, ofertaId, componente, notificar]);

  const jaColetado = status === "coletado_assinatura";
  const habilitado = status === "aprovado" && !coletando;

  return (
    <>
      {jaColetado ? (
        <DicaHover className="inline-flex" aviso="Baixar novamente o PDF do plano">
          <button
            type="button"
            onClick={() => baixarPlanoPdf(ofertaId)}
            aria-label={`Baixar novamente o PDF de ${componente}`}
            className={CLASSE_ICONE}
          >
            <IconeBaixar />
          </button>
        </DicaHover>
      ) : (
        // Botão desabilitado não dispara eventos de mouse, então o motivo vem
        // do `DicaHover`, que escuta por fora.
        <DicaHover
          aviso={
            coletando
              ? "Baixando…"
              : habilitado
                ? "Baixar o PDF do plano e marcá-lo como coletado para assinatura"
                : AVISO_NAO_FINALIZADO
          }
          className={
            coletando
              ? "inline-flex cursor-progress"
              : habilitado
                ? "inline-flex"
                : "inline-flex cursor-not-allowed"
          }
        >
          <form action={acao} className="inline-flex">
            <button
              type="submit"
              disabled={!habilitado}
              aria-busy={coletando}
              aria-label={`Baixar o PDF de ${componente}`}
              className={`${CLASSE_ICONE}${coletando ? " disabled:cursor-progress" : ""}`}
            >
              <IconeBaixar />
            </button>
          </form>
        </DicaHover>
      )}
      {toast}
    </>
  );
}
