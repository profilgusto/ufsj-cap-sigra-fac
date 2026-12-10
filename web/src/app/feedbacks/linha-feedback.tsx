"use client";

import { useEffect, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import type { StatusFeedback } from "@/db/schema";
import { classesBotao } from "@/components/botao";
import { ROTULO_STATUS } from "@/lib/feedback";
import { salvarFeedback } from "./actions";

export type FeedbackLinha = {
  id: string;
  quando: string;
  mensagem: string;
  status: StatusFeedback;
  nota: string;
  usuario: string;
  email: string;
  papel: string;
  curso: string | null;
  pagina: string;
  contexto: Record<string, string>;
};

const STATUS = Object.keys(ROTULO_STATUS) as StatusFeedback[];

const COR_STATUS: Record<StatusFeedback, string> = {
  recebido: "bg-amber-100 text-amber-800",
  em_tratamento: "bg-blue-100 text-blue-800",
  finalizado: "bg-green-100 text-green-800",
};

/** Estado marcado no seletor: o próprio selo do estado (fundo, texto e contorno). */
const ATIVO_STATUS: Record<StatusFeedback, string> = {
  recebido: "border-amber-300 bg-amber-100 text-amber-800",
  em_tratamento: "border-blue-300 bg-blue-100 text-blue-800",
  finalizado: "border-green-300 bg-green-100 text-green-800",
};

/** Estado não marcado: cinza; no hover só texto e contorno ganham a cor do estado. */
const HOVER_STATUS: Record<StatusFeedback, string> = {
  recebido: "hover:border-amber-500 hover:text-amber-600",
  em_tratamento: "hover:border-blue-500 hover:text-blue-500",
  finalizado: "hover:border-green-600 hover:text-green-600",
};

function SeloStatus({ status }: { status: StatusFeedback }) {
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${COR_STATUS[status]}`}
    >
      {ROTULO_STATUS[status]}
    </span>
  );
}

/** Linha da tabela: clicar abre o modal com o detalhe do feedback. */
export function LinhaFeedback({ f }: { f: FeedbackLinha }) {
  const [aberto, setAberto] = useState(false);

  return (
    <>
      <tr
        tabIndex={0}
        role="button"
        aria-label={`Abrir feedback de ${f.usuario}`}
        onClick={() => setAberto(true)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setAberto(true);
          }
        }}
        className="cursor-pointer align-middle transition-colors hover:bg-blue-500/10 focus-visible:bg-blue-500/10 focus-visible:outline-none"
      >
        <td className="whitespace-nowrap px-4 py-3 text-ufsj-gray">
          {f.quando}
        </td>
        <td className="px-4 py-3">
          <p className="font-medium">{f.usuario}</p>
          <p className="text-xs text-ufsj-gray">
            {f.papel}
            {f.curso ? ` · ${f.curso}` : ""}
          </p>
        </td>
        <td className="min-w-64 max-w-xl px-4 py-3 text-ufsj-gray">
          <p className="whitespace-pre-line break-words">
            {f.mensagem.length > 300
              ? `${f.mensagem.slice(0, 300).trimEnd()}…`
              : f.mensagem}
          </p>
        </td>
        <td className="whitespace-nowrap px-4 py-3">
          <SeloStatus status={f.status} />
        </td>
      </tr>
      {aberto &&
        createPortal(
          <ModalFeedback f={f} onFechar={() => setAberto(false)} />,
          document.body,
        )}
    </>
  );
}

function ChipEstado({
  ativo,
  status,
  onClick,
  children,
}: {
  ativo: boolean;
  status: StatusFeedback;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={ativo}
      className={`rounded-full border px-3 py-1 text-sm transition-colors ${
        ativo
          ? `font-medium ${ATIVO_STATUS[status]}`
          : `border-ufsj-gray/30 dark:border-ufsj-gray/50 text-ufsj-gray/70 dark:text-ufsj-gray ${HOVER_STATUS[status]}`
      }`}
    >
      {children}
    </button>
  );
}

/** Botão-ícone discreto que copia os dados de depuração. */
function BotaoCopiar({ texto }: { texto: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <button
      type="button"
      title={copiado ? "Copiado!" : "Copiar dados de depuração"}
      aria-label="Copiar dados de depuração"
      onClick={async () => {
        await navigator.clipboard.writeText(texto);
        setCopiado(true);
        setTimeout(() => setCopiado(false), 2000);
      }}
      className={`grid h-6 w-6 place-items-center rounded transition-colors ${
        copiado
          ? "text-green-700 dark:text-green-400"
          : "text-ufsj-gray/70 hover:bg-ufsj-gray/15 hover:text-ink"
      }`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="h-4 w-4"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {copiado ? (
          <path d="m20 6-11 11-5-5" />
        ) : (
          <>
            <rect x="9" y="9" width="13" height="13" rx="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </>
        )}
      </svg>
    </button>
  );
}

function ModalFeedback({
  f,
  onFechar,
}: {
  f: FeedbackLinha;
  onFechar: () => void;
}) {
  const [status, setStatus] = useState(f.status);
  const [nota, setNota] = useState(f.nota);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  const alterado = status !== f.status || nota.trim() !== f.nota;

  // Esc e clique fora só fecham sem perder edições não salvas.
  const tentarFechar = () => {
    if (!alterado) onFechar();
  };

  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      if (e.key === "Escape" && !alterado) onFechar();
    }
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [alterado, onFechar]);

  function salvar() {
    setErro(null);
    iniciar(async () => {
      const r = await salvarFeedback(f.id, status, nota);
      if (r.error) setErro(r.error);
      else onFechar();
    });
  }

  const detalhes: [string, string][] = [
    ["Página", f.pagina],
    ["E-mail", f.email],
    ...Object.entries(f.contexto),
  ];

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-ufsj-gray/40 p-4 backdrop-blur-sm"
      onClick={tentarFechar}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="feedback-detalhe-titulo"
        className="max-h-full w-full max-w-2xl overflow-y-auto rounded-lg border border-ufsj-gray/30 bg-card p-6 text-left text-ink shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="leading-tight">
            <h3
              id="feedback-detalhe-titulo"
              className="text-lg font-bold text-accent"
            >
              Feedback
            </h3>
            <p className="mt-1 text-sm text-ufsj-gray">
              Recebido em {f.quando}
            </p>
            <p className="mt-1 text-sm">
              <span className="font-medium">{f.usuario}</span>
              <span className="text-ufsj-gray">
                {" "}
                · {f.papel}
                {f.curso ? ` · ${f.curso}` : ""}
              </span>
            </p>
          </div>
          <SeloStatus status={f.status} />
        </div>

        <p className="mt-5 whitespace-pre-wrap break-words rounded border border-ufsj-gray/20 p-3 text-sm">
          {f.mensagem}
        </p>

        <div className="mt-5">
          <div className="flex items-center gap-1.5">
            <h4 className="text-xs font-medium uppercase tracking-wide text-ufsj-gray">
              Dados de depuração
            </h4>
            <BotaoCopiar
              texto={detalhes.map(([k, v]) => `${k}: ${v}`).join("\n")}
            />
          </div>
          <dl className="mt-1 space-y-0.5 text-xs text-ufsj-gray">
            {detalhes.map(([k, v]) => (
              <div key={k} className="break-all">
                <dt className="inline font-medium">{k}: </dt>
                <dd className="inline">{v}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="mt-5">
          <label
            htmlFor="feedback-nota"
            className="text-xs font-medium uppercase tracking-wide text-ufsj-gray"
          >
            Nota pessoal
          </label>
          <textarea
            id="feedback-nota"
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            rows={4}
            maxLength={4000}
            placeholder="Nota pessoal…"
            className="mt-1 w-full resize-y rounded border border-ufsj-gray/40 bg-card px-3 py-2 text-sm text-ink outline-none focus:border-ufsj-red"
          />
        </div>

        <div className="mt-4 text-center">
          <span className="text-xs font-medium uppercase tracking-wide text-ufsj-gray">
            Estado
          </span>
          <div className="mt-1 flex flex-wrap justify-center gap-1.5">
            {STATUS.map((s) => (
              <ChipEstado
                key={s}
                ativo={status === s}
                status={s}
                onClick={() => setStatus(s)}
              >
                {ROTULO_STATUS[s]}
              </ChipEstado>
            ))}
          </div>
        </div>

        {erro && (
          <p role="alert" className="mt-3 text-sm text-accent">
            {erro}
          </p>
        )}

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onFechar}
            disabled={pendente}
            className={classesBotao({ tamanho: "md" })}
          >
            Descartar
          </button>
          <button
            type="button"
            onClick={salvar}
            disabled={pendente || !alterado}
            className={classesBotao({ tom: "confirmar-hover", tamanho: "md" })}
          >
            {pendente ? "Salvando…" : "Salvar"}
          </button>
        </div>
      </div>
    </div>
  );
}
