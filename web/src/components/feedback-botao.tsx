"use client";

import { useActionState, useEffect, useState } from "react";
import { classesBotao } from "@/components/botao";
import {
  enviarFeedback,
  enviarFeedbackDocente,
  type FeedbackState,
} from "@/app/feedbacks/actions";

/**
 * Botão "alto-falante" da topbar: abre um modal (com fundo desfocado) em que o
 * usuário relata bugs, erros ou pede funcionalidades. O envio leva junto a
 * página atual e dados do navegador; nome e papel vêm da sessão, no servidor.
 */
export function FeedbackBotao({ tokenEdicao }: { tokenEdicao?: string } = {}) {
  const [aberto, setAberto] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setAberto(true)}
        aria-label="Enviar feedback"
        data-dica="Enviar feedback"
        className="grid h-9 w-9 sm:h-8 sm:w-8 place-items-center rounded-md text-ufsj-white/90 transition hover:bg-ufsj-white/15"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          width="20"
          height="20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          <line x1="8" y1="9" x2="16" y2="9" />
          <line x1="8" y1="13" x2="13" y2="13" />
        </svg>
      </button>
      {aberto && (
        <ModalFeedback
          tokenEdicao={tokenEdicao}
          onFechar={() => setAberto(false)}
        />
      )}
    </>
  );
}

function ModalFeedback({
  onFechar,
  tokenEdicao,
}: {
  onFechar: () => void;
  tokenEdicao?: string;
}) {
  // O modal só monta após um clique, então `window` já existe aqui.
  const [contexto] = useState<Record<string, string>>(() => ({
    pagina: window.location.pathname + window.location.search,
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    tela: `${screen.width}x${screen.height}`,
    tema: document.documentElement.getAttribute("data-theme") ?? "",
    idioma: navigator.language,
    fusoHorario: Intl.DateTimeFormat().resolvedOptions().timeZone,
  }));
  const [estado, acao, pendente] = useActionState<FeedbackState, FormData>(
    tokenEdicao ? enviarFeedbackDocente.bind(null, tokenEdicao) : enviarFeedback,
    undefined,
  );

  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      if (e.key === "Escape") onFechar();
    }
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [onFechar]);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-ufsj-gray/40 p-4 backdrop-blur-sm"
      onClick={onFechar}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="feedback-titulo"
        className="w-full max-w-lg rounded-lg border border-ufsj-gray/30 bg-card p-6 text-left text-ink shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="feedback-titulo" className="text-lg font-bold text-accent">
          Enviar feedback
        </h3>

        {estado?.ok ? (
          <>
            <p className="mt-3 text-sm leading-relaxed text-ink/80">
              Obrigado! Seu feedback foi recebido e será analisado pela equipe
              do FAC.
            </p>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={onFechar}
                className={classesBotao({ tamanho: "md" })}
              >
                Fechar
              </button>
            </div>
          </>
        ) : (
          <form action={acao}>
            <p className="mt-3 text-sm leading-relaxed text-ink/80">
              Por gentileza, relate aqui qualquer bug ou erro que encontrou, ou
              a funcionalidade que gostaria de ver no FAC. Quanto mais detalhes
              (o que você tentava fazer, o que esperava e o que aconteceu),
              mais fácil será ajudar.
            </p>
            {Object.entries(contexto).map(([n, v]) => (
              <input key={n} type="hidden" name={n} value={v} />
            ))}
            <textarea
              name="mensagem"
              required
              minLength={5}
              maxLength={4000}
              rows={6}
              autoFocus
              placeholder="Descreva aqui…"
              className="mt-4 w-full resize-y rounded border border-ufsj-gray/40 bg-card px-3 py-2 text-sm text-ink outline-none focus:border-ufsj-red"
            />
            {estado?.error && (
              <p role="alert" className="mt-2 text-sm text-accent">
                {estado.error}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={onFechar}
                className={classesBotao({ tamanho: "md" })}
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={pendente}
                className={classesBotao({ tom: "info-hover", tamanho: "md" })}
              >
                {pendente ? "Enviando…" : "Enviar"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
