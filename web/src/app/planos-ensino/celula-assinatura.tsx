"use client";

import { useActionState, useEffect, useRef } from "react";
import { Botao } from "@/components/botao";
import { DicaHover } from "@/components/dica-hover";
import { useToast } from "@/components/toast";
import { baixarPlanoPdf } from "@/lib/baixar-plano-pdf";
import type { StatusOferta } from "@/db/schema";
import { coletarParaAssinatura, type ColetaEstado } from "./actions";
import { BotaoPlanoAssinado, type PlanoAssinadoInfo } from "./plano-assinado";

/** Ícone de caneta (mesmo traço do chip "Assinatura"). */
function IconeCaneta() {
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
      <path d="M12 19h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z" />
    </svg>
  );
}

const AVISO_NAO_FINALIZADO =
  "Só é possível coletar depois que o plano estiver validado na revisão.";

/**
 * Célula da coluna "Assinatura": oferece a coleta enquanto o plano não foi
 * coletado e, depois disso, o arquivamento do PDF assinado.
 *
 * As duas fases moram no MESMO componente de propósito. A coleta muda o status
 * da oferta e revalida a página, então o resultado da ação e a nova árvore
 * vinda do servidor chegam no mesmo commit: se cada fase fosse um componente
 * irmão escolhido lá em cima, o botão de coleta desmontaria nesse commit e o
 * efeito que baixa o PDF (e o toast) nunca chegaria a rodar. Mantendo o
 * componente montado através da troca de fase, o download e o aviso
 * sobrevivem à revalidação.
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
  const habilitado = status === "finalizado" && !coletando;

  return (
    <>
      {jaColetado ? (
        // Coletado o plano, a coluna deixa de oferecer a coleta e passa a
        // cuidar do arquivamento do PDF assinado.
        <BotaoPlanoAssinado
          ofertaId={ofertaId}
          componente={componente}
          assinado={assinado}
          podeSubstituir={podeSubstituir}
        />
      ) : (
        // Botão desabilitado não dispara eventos de mouse (nem o `title`
        // nativo), então o motivo vem do `DicaHover`, que escuta por fora.
        <DicaHover
          aviso={habilitado || coletando ? null : AVISO_NAO_FINALIZADO}
          className={
            coletando
              ? "inline-flex cursor-progress"
              : habilitado
                ? "inline-flex"
                : "inline-flex cursor-not-allowed"
          }
        >
          <form action={acao} className="inline-flex">
            <Botao
              type="submit"
              tamanho="xs"
              disabled={!habilitado}
              aria-busy={coletando}
              title={
                habilitado
                  ? "Baixar o PDF oficial e marcar o plano como coletado"
                  : undefined
              }
              className={`whitespace-nowrap${coletando ? " disabled:cursor-progress" : ""}`}
            >
              <IconeCaneta />
              {coletando ? "coletando…" : "Coletar para assinatura"}
            </Botao>
          </form>
        </DicaHover>
      )}
      {toast}
    </>
  );
}
