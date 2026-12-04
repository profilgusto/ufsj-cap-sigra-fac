"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { carregarHistoricoPlano, type EventoHistorico } from "./actions";
import { Secao } from "./secao-plano";

/** "06/08/2026 às 14:30" — data e hora do evento, sempre em Brasília. */
export function formatarQuando(iso: string): string {
  const d = new Date(iso);
  const data = d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const hora = d.toLocaleTimeString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${data} às ${hora}`;
}

function ChevronBaixo() {
  return (
    <svg
      width={14}
      height={14}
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
 * Uma etapa do histórico só expande quando há o que mostrar: o conteúdo
 * submetido (submissões) ou a mensagem enviada ao docente (devoluções).
 */
function detalhavel(e: EventoHistorico): boolean {
  return e.submissao !== null || e.parecer !== null;
}

/**
 * Tabela com o trâmite completo do plano — uma linha por etapa, da primeira à
 * atual, com a data/hora da transição. Fica sempre montada e abre/fecha em
 * altura animada conforme `aberto` (o toggle "Histórico"), como os painéis de
 * filtro da app; a consulta só sai na primeira abertura, e não ao montar.
 *
 * As linhas de submissão e de devolução abrem o detalhe ali mesmo, numa linha
 * logo abaixo da clicada — nada de modal sobreposto, para que a etapa e o seu
 * conteúdo fiquem lado a lado. Cada uma tem o seu estado: dá para comparar duas
 * submissões abertas ao mesmo tempo.
 *
 * A margem de baixo entra junto com a abertura porque quem usa põe o histórico
 * colado no painel da ementa: fechado, ele não deve ocupar espaço nenhum.
 */
export function HistoricoPlano({
  ofertaId,
  aberto,
}: {
  ofertaId: string;
  aberto: boolean;
}) {
  const [eventos, setEventos] = useState<EventoHistorico[] | null>(null);
  const [expandidos, setExpandidos] = useState<ReadonlySet<string>>(new Set());
  const pedido = useRef(false);

  useEffect(() => {
    if (!aberto || pedido.current) return;
    pedido.current = true;
    carregarHistoricoPlano(ofertaId).then(setEventos);
  }, [aberto, ofertaId]);

  function alternar(id: string) {
    setExpandidos((atuais) => {
      const proximos = new Set(atuais);
      if (!proximos.delete(id)) proximos.add(id);
      return proximos;
    });
  }

  return (
    <div
      className={`grid transition-[grid-template-rows,margin] duration-300 ease-out ${
        aberto ? "mb-5 grid-rows-[1fr]" : "mb-0 grid-rows-[0fr]"
      }`}
      aria-hidden={!aberto}
    >
      <div className="overflow-hidden">
        <section className="rounded-lg border border-ufsj-gray/30">
          <h3 className="px-4 py-3 text-sm font-bold uppercase text-ufsj-gray">
            Histórico do plano
          </h3>
          <div className="border-t border-ufsj-gray/20 px-4 py-3">
            {eventos === null && (
              <p className="py-2 text-center text-sm text-ufsj-gray">Carregando…</p>
            )}
            {eventos !== null && eventos.length === 0 && (
              <p className="py-2 text-center text-sm text-ufsj-gray">
                Nenhuma etapa registrada até agora.
              </p>
            )}
            {eventos !== null && eventos.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-ufsj-gray/30 text-left text-xs uppercase tracking-wide text-ufsj-gray">
                      <th className="py-2 pr-3 font-medium">Status</th>
                      <th className="py-2 pr-3 font-medium">Data/hora</th>
                      <th className="py-2 font-medium">Por</th>
                    </tr>
                  </thead>
                  <tbody>
                    {eventos.map((e) => {
                      const clicavel = detalhavel(e);
                      const expandido = expandidos.has(e.id);
                      return (
                        <Fragment key={e.id}>
                          <tr
                            // Só as etapas com detalhe viram botão: as demais não
                            // têm o que abrir e ficam como linha comum.
                            {...(clicavel
                              ? {
                                  role: "button",
                                  tabIndex: 0,
                                  "aria-expanded": expandido,
                                  onClick: () => alternar(e.id),
                                  onKeyDown: (ev: React.KeyboardEvent) => {
                                    if (ev.key === "Enter" || ev.key === " ") {
                                      ev.preventDefault();
                                      alternar(e.id);
                                    }
                                  },
                                  title: e.parecer
                                    ? "Ver a mensagem enviada ao docente"
                                    : "Ver o conteúdo desta submissão",
                                }
                              : {})}
                            className={`border-b border-ufsj-gray/15 ${
                              clicavel
                                ? "cursor-pointer hover:bg-ufsj-gray/10 focus:bg-ufsj-gray/10 focus:outline-none"
                                : ""
                            }`}
                          >
                            <td className="py-2 pr-3">
                              <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                                {e.etapa}
                                {clicavel && (
                                  <span
                                    className={`text-accent transition-transform ${
                                      expandido ? "rotate-180" : ""
                                    }`}
                                  >
                                    <ChevronBaixo />
                                  </span>
                                )}
                              </span>
                            </td>
                            <td className="py-2 pr-3 whitespace-nowrap text-ufsj-gray">
                              {formatarQuando(e.quando)}
                            </td>
                            <td className="py-2 text-ufsj-gray">{e.ator ?? "—"}</td>
                          </tr>
                          {clicavel && (
                            <tr className="border-b border-ufsj-gray/15">
                              <td colSpan={3} className="p-0">
                                <PainelLinha expandido={expandido}>
                                  <DetalheEvento evento={e} />
                                </PainelLinha>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

/**
 * Área que se abre dentro da linha do histórico. Mesma animação de altura dos
 * painéis expansíveis da app, aplicada aqui a uma célula da tabela.
 */
function PainelLinha({
  expandido,
  children,
}: {
  expandido: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`grid transition-[grid-template-rows] duration-300 ease-out ${
        expandido ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
      }`}
    >
      <div className="overflow-hidden">
        <div className={expandido ? "px-3 pb-4 pt-1" : "px-3"}>{children}</div>
      </div>
    </div>
  );
}

/** Conteúdo submetido ou mensagem enviada, conforme a etapa. */
function DetalheEvento({ evento }: { evento: EventoHistorico }) {
  return (
    <div className="space-y-4 rounded border border-ufsj-gray/20 bg-ufsj-gray/5 px-4 py-3">
      {evento.parecer && (
        <div>
          <h4 className="mb-1 text-xs font-bold uppercase tracking-wide text-ufsj-gray">
            Mensagem enviada ao docente
          </h4>
          <p className="whitespace-pre-wrap border-l-4 border-ufsj-red bg-card px-4 py-2 text-sm text-ink">
            {evento.parecer}
          </p>
        </div>
      )}
      {evento.submissao && (
        <div>
          <h4 className="mb-1 text-xs font-bold uppercase tracking-wide text-ufsj-gray">
            Plano submetido pelo docente
          </h4>
          <div className="space-y-4 border-l-4 border-ufsj-red bg-card px-4 py-3">
            {evento.submissao.competenciasHabilidades !== undefined && (
              <Secao
                titulo="Competências e Habilidades"
                html={evento.submissao.competenciasHabilidades}
              />
            )}
            <Secao
              titulo="Conteúdo Programático"
              html={evento.submissao.conteudoProgramatico}
            />
            <Secao
              titulo="Metodologia de Ensino"
              html={evento.submissao.metodologiaEnsino}
            />
            <Secao
              titulo="Controle de Frequência e Critérios de Avaliação"
              html={evento.submissao.controleFreqAvaliacao}
            />
          </div>
        </div>
      )}
    </div>
  );
}
