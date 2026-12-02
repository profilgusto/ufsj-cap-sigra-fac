"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { StatusOferta } from "@/db/schema";
import { planoFinalizado, planoSubmetido } from "@/lib/plano-status";
import {
  carregarPlanoRevisao,
  devolverParaRevisao,
  finalizarPlano,
  type EmentaRevisao,
  type PlanoRevisao,
  type RevisaoEstado,
} from "./actions";
import { HistoricoPlano } from "./historico-plano";
import { Secao } from "./secao-plano";
import { Bibliografia } from "@/components/bibliografia";
import { classesBotao } from "@/components/botao";
import { PainelExpansivelDiv } from "@/components/filtros-toggle";
import { PdfPreview } from "@/components/pdf-preview";

function ChevronBaixo() {
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M4 6 8 10 12 6" />
    </svg>
  );
}

/**
 * Ementa oficial da disciplina (PPC), colapsada por padrão: durante a revisão
 * ela é referência ocasional, não o conteúdo principal do modal. Reproduz o
 * mesmo painel que o docente vê na tela de edição do plano.
 */
function PainelEmenta({ ementa: e }: { ementa: EmentaRevisao }) {
  const [aberto, setAberto] = useState(false);
  return (
    <section className="rounded-lg border border-ufsj-gray/30">
      <button
        type="button"
        onClick={() => setAberto(!aberto)}
        aria-expanded={aberto}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
      >
        <span className="text-sm font-bold uppercase text-ufsj-gray">
          Ementa da disciplina {e.componenteCurricular} — PPC {e.curriculo}
        </span>
        <span
          className={`shrink-0 text-accent transition-transform ${
            aberto ? "rotate-180" : ""
          }`}
        >
          <ChevronBaixo />
        </span>
      </button>
      <PainelExpansivelDiv expandido={aberto}>
        <div className="space-y-6 text-sm">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-ufsj-gray/20 bg-ufsj-gray/5 px-3 py-2">
              <dt className="text-xs font-medium uppercase tracking-wide text-ufsj-gray">
                Período
              </dt>
              <dd className="mt-0.5">{e.periodo}</dd>
            </div>
            <div className="rounded-lg border border-ufsj-gray/20 bg-ufsj-gray/5 px-3 py-2">
              <dt className="text-xs font-medium uppercase tracking-wide text-ufsj-gray">
                Carga horária
              </dt>
              <dd className="mt-0.5">
                {e.chTotal}h
                <span className="ml-1 text-xs text-ufsj-gray">
                  ({e.chTeorica ?? "—"}T + {e.chPratica ?? "—"}P)
                </span>
              </dd>
            </div>
            <div className="rounded-lg border border-ufsj-gray/20 bg-ufsj-gray/5 px-3 py-2">
              <dt className="text-xs font-medium uppercase tracking-wide text-ufsj-gray">
                Pré-requisito
              </dt>
              <dd className="mt-0.5">{e.preRequisito}</dd>
            </div>
            <div className="rounded-lg border border-ufsj-gray/20 bg-ufsj-gray/5 px-3 py-2">
              <dt className="text-xs font-medium uppercase tracking-wide text-ufsj-gray">
                Correquisito
              </dt>
              <dd className="mt-0.5">{e.correquisito}</dd>
            </div>
          </dl>
          <section>
            <h3 className="mb-2 border-b border-ufsj-gray/30 pb-1 font-bold uppercase">
              Ementa
            </h3>
            <p className="text-justify leading-relaxed">{e.ementa}</p>
          </section>
          <section>
            <h3 className="mb-2 border-b border-ufsj-gray/30 pb-1 font-bold uppercase">
              Objetivos
            </h3>
            <p className="text-justify leading-relaxed">{e.objetivos}</p>
          </section>
          <section>
            <h3 className="mb-2 border-b border-ufsj-gray/30 pb-1 font-bold uppercase">
              Bibliografia Básica
            </h3>
            <Bibliografia refs={e.bibliografiaBasica} />
          </section>
          <section>
            <h3 className="mb-2 border-b border-ufsj-gray/30 pb-1 font-bold uppercase">
              Bibliografia Complementar
            </h3>
            <Bibliografia refs={e.bibliografiaComplementar} />
          </section>
        </div>
      </PainelExpansivelDiv>
    </section>
  );
}

/**
 * Modal de revisão de um plano submetido (visão da coordenação): mostra o
 * conteúdo enviado pelo docente e, numa barra fixa no topo, os botões
 * "Histórico", "Ver PDF" (abre a pré-visualização sobreposta) e — quando o
 * plano aguarda revisão — "Devolver para revisão" e "Marcar como válido".
 * Carrega o conteúdo sob demanda ao abrir.
 *
 * "Histórico" é um toggle: abre, logo acima da ementa, a tabela com todas as
 * etapas já percorridas pelo plano; dela saem os detalhes de cada submissão e
 * de cada devolução, expandidos na própria linha da tabela.
 *
 * "Devolver para revisão" é um toggle: expande, logo abaixo da barra, o campo
 * do parecer e o botão crítico que dispara o e-mail de correção ao docente —
 * ambas as ações passam por um diálogo de confirmação.
 *
 * Antes da primeira submissão (link enviado, aberto ou rascunho em andamento)
 * ainda não há plano para revisar: o modal vira apenas acompanhamento, com o
 * botão "Histórico" — já aberto — como único conteúdo.
 */
export function RevisaoModal({
  ofertaId,
  componente,
  docentes,
  status,
  onClose,
}: {
  ofertaId: string;
  componente: string;
  docentes: string[];
  status: StatusOferta;
  onClose: () => void;
}) {
  const router = useRouter();
  // Sem submissão não há o que revisar: o modal fica só com o histórico.
  const submetido = planoSubmetido(status);
  const [dados, setDados] = useState<PlanoRevisao | null | undefined>(undefined);
  const [confirmandoFinalizar, setConfirmandoFinalizar] = useState(false);
  const [confirmandoDevolver, setConfirmandoDevolver] = useState(false);
  const [mostrandoPdf, setMostrandoPdf] = useState(false);
  // Único conteúdo do modal antes da submissão → já abre expandido.
  const [historicoAberto, setHistoricoAberto] = useState(!submetido);
  const [parecerAberto, setParecerAberto] = useState(false);
  const [parecer, setParecer] = useState("");

  const [estDevolver, actDevolver, devolvendo] = useActionState<
    RevisaoEstado,
    FormData
  >(devolverParaRevisao.bind(null, ofertaId), null);
  const [estFinalizar, actFinalizar, finalizando] = useActionState<
    RevisaoEstado,
    FormData
  >(finalizarPlano.bind(null, ofertaId), null);

  useEffect(() => {
    carregarPlanoRevisao(ofertaId).then(setDados);
  }, [ofertaId]);

  // Fecha e atualiza a tabela quando qualquer das ações conclui com sucesso.
  const devolveuOk = estDevolver !== null && "ok" in estDevolver;
  const finalizouOk = estFinalizar !== null && "ok" in estFinalizar;
  useEffect(() => {
    if (devolveuOk || finalizouOk) {
      router.refresh();
      onClose();
    }
  }, [devolveuOk, finalizouOk, router, onClose]);

  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      // Com o PDF aberto por cima, o Esc é dele: fecha só a pré-visualização.
      if (e.key !== "Escape" || mostrandoPdf) return;
      e.stopPropagation();
      onClose();
    }
    document.addEventListener("keydown", aoTeclar, true);
    return () => document.removeEventListener("keydown", aoTeclar, true);
  }, [onClose, mostrandoPdf]);

  const aguardando = status === "aguardando_revisao";
  const emRevisao = status === "em_revisao";
  const finalizado = planoFinalizado(status);
  const coletado = status === "coletado_assinatura";
  const erro =
    (estDevolver && "error" in estDevolver ? estDevolver.error : null) ??
    (estFinalizar && "error" in estFinalizar ? estFinalizar.error : null);
  // Depois de validado o PDF oficial já é o da tabela (e o do e-mail); aqui só
  // faz sentido a prévia de quem ainda está revisando.
  const preverPdf = submetido && !finalizado;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-ufsj-gray/60 px-4 py-8 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={
          submetido
            ? `Revisar plano de ${componente}`
            : `Histórico do plano de ${componente}`
        }
        className="w-full max-w-3xl rounded-lg bg-card shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 rounded-t-lg bg-ufsj-red px-6 py-4 text-ufsj-white">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide opacity-90">
              {submetido
                ? "Revisão do plano de ensino"
                : "Acompanhamento do plano de ensino"}
            </p>
            <h2 className="truncate text-lg font-bold">{componente}</h2>
            {docentes.length > 0 && (
              <p className="truncate text-xs font-medium tracking-wide opacity-90">
                {docentes.join(" · ")}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="flex-none text-2xl leading-none opacity-90 hover:opacity-100"
          >
            ×
          </button>
        </div>

        {dados && (
          <div
            // Com o painel do parecer aberto, a separação fica por conta da
            // borda de topo dele — sem isto as duas viram uma linha dupla.
            className={`flex flex-wrap items-center justify-center gap-3 px-6 py-3 ${
              parecerAberto ? "" : "border-b border-ufsj-gray/20"
            }`}
          >
            <button
              type="button"
              onClick={() => setHistoricoAberto(!historicoAberto)}
              aria-expanded={historicoAberto}
              className={classesBotao({
                tom: historicoAberto ? "ativo" : "neutro",
                tamanho: "md",
              })}
            >
              Histórico
            </button>
            {/* Sem submissão não há plano para gerar PDF. */}
            {preverPdf && (
              <button
                type="button"
                onClick={() => setMostrandoPdf(true)}
                className={classesBotao({ tamanho: "md" })}
              >
                Ver PDF preliminar
              </button>
            )}
            {aguardando && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    // Cada abertura começa um parecer novo: o anterior já está
                    // visível em "Último parecer enviado", abaixo no modal.
                    if (!parecerAberto) setParecer("");
                    setParecerAberto(!parecerAberto);
                  }}
                  aria-expanded={parecerAberto}
                  disabled={devolvendo || finalizando}
                  className={classesBotao({
                    tom: parecerAberto ? "atencao-ativo" : "atencao",
                    tamanho: "md",
                  })}
                >
                  Devolver para revisão
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmandoFinalizar(true)}
                  disabled={devolvendo || finalizando}
                  className={classesBotao({ tom: "confirmar", tamanho: "md" })}
                >
                  Marcar como válido
                </button>
              </>
            )}
          </div>
        )}

        {dados && aguardando && (
          <div className={parecerAberto ? "border-b border-ufsj-gray/20" : ""}>
            <PainelExpansivelDiv expandido={parecerAberto}>
              {/* Submetido pelo botão "Confirmar" do diálogo de confirmação,
                  ligado por `form="parecer-revisao"`. */}
              <form
                id="parecer-revisao"
                action={actDevolver}
                className="space-y-2"
                onSubmit={() => setConfirmandoDevolver(false)}
              >
                <label
                  htmlFor="parecer"
                  className="block text-sm font-medium text-ink"
                >
                  Parecer para o docente (obrigatório para devolver)
                </label>
                <textarea
                  id="parecer"
                  name="parecer"
                  rows={4}
                  value={parecer}
                  onChange={(e) => setParecer(e.target.value)}
                  placeholder="Descreva o que precisa ser corrigido…"
                  className="w-full rounded border border-ufsj-gray/40 bg-card px-3 py-2 text-sm focus:border-ufsj-red focus:outline-none"
                />
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={() => setConfirmandoDevolver(true)}
                    disabled={devolvendo || finalizando || parecer.trim() === ""}
                    className={classesBotao({ tom: "critico", tamanho: "md" })}
                  >
                    {devolvendo ? "Enviando…" : "Enviar revisão para o docente"}
                  </button>
                </div>
              </form>
            </PainelExpansivelDiv>
          </div>
        )}

        <div className="max-h-[75vh] space-y-5 overflow-y-auto p-6">
          {dados === undefined && (
            <p className="py-6 text-center text-ufsj-gray">Carregando…</p>
          )}
          {dados === null && (
            <p className="py-6 text-center text-accent">Plano não encontrado.</p>
          )}
          {dados && !submetido && (
            <>
              <p className="rounded border border-sky-300 bg-sky-50 px-4 py-2 text-sm text-sky-800 dark:border-sky-500/40 dark:bg-sky-500/10 dark:text-sky-300">
                O docente ainda não submeteu este plano de ensino. Por enquanto,
                só há o histórico do trâmite abaixo.
              </p>
              <HistoricoPlano ofertaId={ofertaId} aberto={historicoAberto} />
            </>
          )}
          {dados && submetido && (
            <>
              {emRevisao && (
                <p className="rounded border border-orange-300 bg-orange-50 px-4 py-2 text-sm text-orange-800 dark:border-orange-500/40 dark:bg-orange-500/10 dark:text-orange-300">
                  Plano devolvido — aguardando o docente aplicar os ajustes e
                  reenviar. Reenviado, ele volta para "Aguardando revisão".
                </p>
              )}
              {finalizado && (
                <p className="rounded border border-green-300 bg-green-50 px-4 py-2 text-sm text-green-800 dark:border-green-500/40 dark:bg-green-500/10 dark:text-green-300">
                  Plano finalizado.{coletado && " Já foi coletado para assinatura."}{" "}
                  O PDF oficial pode ser baixado no modo “Assinatura” da tabela.
                </p>
              )}

              {/* Histórico e ementa num bloco só: assim o espaço entre os dois
                  acompanha a animação do histórico, em vez de ficar preso ao
                  `space-y` do container. */}
              <div>
                <HistoricoPlano ofertaId={ofertaId} aberto={historicoAberto} />
                <PainelEmenta ementa={dados.ementa} />
              </div>

              <Secao titulo="Conteúdo Programático" html={dados.conteudoProgramatico} />
              <Secao titulo="Metodologia de Ensino" html={dados.metodologiaEnsino} />
              <Secao
                titulo="Controle de Frequência e Critérios de Avaliação"
                html={dados.controleFreqAvaliacao}
              />

              {dados.parecerRevisao && (emRevisao || finalizado) && (
                <section>
                  <h3 className="mb-1 text-sm font-bold uppercase text-ufsj-gray">
                    Último parecer enviado
                  </h3>
                  <p className="whitespace-pre-wrap rounded border-l-4 border-ufsj-red bg-ufsj-gray/5 px-4 py-2 text-sm text-ink">
                    {dados.parecerRevisao}
                  </p>
                </section>
              )}

              {erro && <p className="text-sm text-accent">{erro}</p>}
            </>
          )}
        </div>
      </div>

      {mostrandoPdf && (
        <PdfPreview
          ofertaId={ofertaId}
          titulo={`PDF preliminar — ${componente}`}
          onClose={() => setMostrandoPdf(false)}
        />
      )}

      {confirmandoDevolver && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-ufsj-gray/40 p-4 backdrop-blur-sm"
          onClick={(e) => {
            e.stopPropagation();
            if (!devolvendo) setConfirmandoDevolver(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-lg border border-ufsj-gray/30 bg-card p-6 text-ink shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-accent">
              Enviar revisão para o docente?
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-ink/80">
              O plano volta para <strong>em revisão</strong> e o docente recebe um{" "}
              <strong>e-mail</strong> com o parecer, para aplicar as correções e
              reenviar.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmandoDevolver(false)}
                disabled={devolvendo}
                className={classesBotao({ tamanho: "md" })}
              >
                Cancelar
              </button>
              <button
                type="submit"
                form="parecer-revisao"
                disabled={devolvendo}
                className={classesBotao({ tom: "critico", tamanho: "md" })}
              >
                {devolvendo ? "Enviando…" : "Confirmar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmandoFinalizar && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-ufsj-gray/40 p-4 backdrop-blur-sm"
          onClick={(e) => {
            e.stopPropagation();
            if (!finalizando) setConfirmandoFinalizar(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-lg border border-ufsj-gray/30 bg-card p-6 text-ink shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-accent">Marcar plano como válido?</h3>
            <p className="mt-3 text-sm leading-relaxed text-ink/80">
              O plano será <strong>finalizado</strong> e o <strong>PDF oficial</strong>{" "}
              (sem a tarja "preliminar") será gerado. O docente não poderá mais
              editá-lo e receberá um <strong>e-mail</strong> com o PDF do plano
              validado, com o histórico do trâmite.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmandoFinalizar(false)}
                disabled={finalizando}
                className={classesBotao({ tamanho: "md" })}
              >
                Cancelar
              </button>
              <form action={actFinalizar}>
                <button
                  type="submit"
                  disabled={finalizando}
                  className={classesBotao({ tom: "confirmar", tamanho: "md" })}
                >
                  {finalizando ? "Finalizando…" : "Confirmar"}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
