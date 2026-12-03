"use client";

import Link from "next/link";
import { useState } from "react";
import {
  RotuloDisciplina,
  TextoComDisciplinas,
} from "@/app/disciplinas/disciplinas-quick-info";
import type { solicitacao, solicitacaoAnexo } from "@/db/schema";
import {
  disciplinasMatriculaEstruturadas,
  disciplinasQuebraEstruturadas,
  nomeDisciplinaParaCopia,
  ROTULO_ANEXO,
  ROTULO_TIPO,
  rotulosOptativas,
} from "@/lib/solicitacoes";
import { AnexoPreview } from "./anexo-preview";
import { BotaoCopiar } from "./botao-copiar";
import { DisciplinasMatricula } from "./disciplinas-matricula";
import { ParecerForm, type ParecerFormHandle } from "./[id]/parecer-form";
import { classesBotao } from "@/components/botao";

type Solicitacao = typeof solicitacao.$inferSelect;
type Anexo = typeof solicitacaoAnexo.$inferSelect;

const fmtData = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

/**
 * Corpo dos detalhes de uma solicitação (solicitação e parecer — os dados do
 * discente ficam no cabeçalho de cada contexto, não aqui). Compartilhado
 * entre a página dedicada (`[id]/page.tsx`) e o modal de análise aberto a
 * partir da tabela.
 *
 * Os nomes de disciplinas citados abrem a caixa de informações rápidas do PPC
 * (a mesma de /disciplinas), então este componente precisa estar dentro de um
 * `QuickInfoProvider` com as disciplinas do curso.
 *
 * `onFechar`, quando informado, troca o link "Voltar ao dashboard" por um
 * botão que fecha o modal; sem ele, assume-se a página dedicada. `onConcluido`
 * é repassado ao ParecerForm para permitir recarregar os dados após o envio
 * do parecer final. `parecerRef`, quando informado, permite ao modal salvar
 * edições pendentes do parecer antes de fechar.
 */
export function DetalheConteudo({
  s,
  anexos,
  catalogoDisciplinas,
  onFechar,
  onConcluido,
  parecerRef,
}: {
  s: Solicitacao;
  anexos: Anexo[];
  catalogoDisciplinas: string[];
  onFechar?: () => void;
  onConcluido?: () => void;
  parecerRef?: React.Ref<ParecerFormHandle>;
}) {
  const [preview, setPreview] = useState<Anexo | null>(null);
  const optativas = rotulosOptativas(s);
  const quebra = disciplinasQuebraEstruturadas(
    s.disciplinaQuebra,
    catalogoDisciplinas,
  );

  return (
    <>
      <section className="rounded-lg border border-ufsj-gray/30 bg-card p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 className="font-bold">Solicitação</h2>
          {anexos.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {anexos.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setPreview(a)}
                  className={classesBotao({ tamanho: "xs" })}
                >
                  {ROTULO_ANEXO[a.tipo]}
                </button>
              ))}
            </div>
          )}
        </div>
        <dl className="mt-3 space-y-4 text-sm">
          <div>
            <dt className="text-ufsj-gray">Tipo</dt>
            <dd>
              {s.tipo === "outro" && s.tipoOutro
                ? `Outro: ${s.tipoOutro}`
                : ROTULO_TIPO[s.tipo]}
            </dd>
          </div>
          {s.disciplinasMatricula && (
            <div>
              <dt className="text-ufsj-gray">Disciplina(s) para matrícula</dt>
              <dd>
                <p className="mb-1.5 text-xs text-ufsj-gray">
                  Marque as que o discente foi efetivamente matriculado —
                  considerado no e-mail de parecer.
                </p>
                <DisciplinasMatricula
                  solicitacaoId={s.id}
                  disciplinas={disciplinasMatriculaEstruturadas(s, catalogoDisciplinas)}
                  confirmadas={s.disciplinasMatriculaConfirmadas ?? []}
                />
              </dd>
            </div>
          )}
          {s.disciplinasDesmatricula && (
            <div>
              <dt className="text-ufsj-gray">
                Disciplina(s) para desmatrícula
              </dt>
              <dd>
                <TextoComDisciplinas texto={s.disciplinasDesmatricula} />
              </dd>
            </div>
          )}
          {quebra.length > 0 && (
            <div>
              <dt className="text-ufsj-gray">
                {s.tipo === "inconsistencia_historico"
                  ? "Disciplina cursada/aprovada (pré-requisito não reconhecido)"
                  : "Pré-requisito a quebrar"}
              </dt>
              <dd>
                {/* Lista com tracinhos, alinhada com as caixas de seleção das
                    disciplinas para matrícula logo acima. */}
                <ul className="mt-1 space-y-1.5">
                  {quebra.map((d) => (
                    <li key={d} className="flex items-start gap-2">
                      <span aria-hidden className="flex-none text-ufsj-gray">
                        –
                      </span>
                      <span>
                        <RotuloDisciplina rotulo={d} />{" "}
                        <BotaoCopiar
                          valor={nomeDisciplinaParaCopia(d)}
                          rotulo="nome da disciplina (caixa alta, sem acentos)"
                        />
                      </span>
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
          )}
          {optativas.length > 0 && (
            <div>
              <dt className="text-ufsj-gray">
                {optativas.length > 1
                  ? "Optativas de outro curso"
                  : "Optativa de outro curso"}
              </dt>
              <dd>
                <p className="mb-1.5 text-xs text-ufsj-gray">
                  Marque as que o discente foi efetivamente matriculado —
                  considerado no e-mail de parecer.
                </p>
                <DisciplinasMatricula
                  solicitacaoId={s.id}
                  disciplinas={optativas}
                  confirmadas={s.disciplinasMatriculaConfirmadas ?? []}
                />
              </dd>
            </div>
          )}
          {s.relato && (
            <div>
              <dt className="text-ufsj-gray">
                {s.tipo === "quebra_pre_requisito" ||
                s.tipo === "inconsistencia_historico" ||
                s.tipo === "extrapolacao_carga_horaria"
                  ? "Justificativa"
                  : "Relato detalhado"}
              </dt>
              <dd className="whitespace-pre-wrap text-justify">{s.relato}</dd>
            </div>
          )}
          {s.disciplinasPretendidas && (
            <div>
              <dt className="text-ufsj-gray">
                Disciplinas pretendidas / curso de oferecimento
              </dt>
              <dd className="whitespace-pre-wrap">
                <TextoComDisciplinas texto={s.disciplinasPretendidas} />
              </dd>
            </div>
          )}
        </dl>
      </section>

      <section className="rounded-lg border border-ufsj-gray/30 bg-card p-5 shadow-sm">
        <h2 className="font-bold">Parecer da coordenação</h2>
        {s.respondidaEm ? (
          <div className="mt-3 space-y-3 text-sm">
            <p className="rounded border border-emerald-300 bg-emerald-50 px-4 py-3 text-emerald-800">
              Concluída em {fmtData.format(s.respondidaEm)} — o discente foi
              notificado por email ({s.email}).
            </p>
            {s.resposta && (
              <div>
                <dt className="text-ufsj-gray">Resposta enviada</dt>
                <dd className="mt-1 whitespace-pre-wrap">{s.resposta}</dd>
              </div>
            )}
            <div className="text-center">
              {onFechar ? (
                <button
                  type="button"
                  onClick={onFechar}
                  className={classesBotao({ tamanho: "md" })}
                >
                  Fechar
                </button>
              ) : (
                <Link
                  href="/inscricoes-periodicas"
                  className={classesBotao({ tamanho: "md" })}
                >
                  Voltar ao dashboard
                </Link>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-3">
            <ParecerForm
              id={s.id}
              statusAtual={s.status}
              respostaAtual={s.resposta ?? ""}
              notasAtuais={s.notasInternas ?? ""}
              emailDiscente={s.email}
              necessidadesEspeciais={s.necessidadesEspeciais}
              onConcluido={onConcluido}
              ref={parecerRef}
            />
          </div>
        )}
      </section>

      {preview && (
        <AnexoPreview anexo={preview} onClose={() => setPreview(null)} />
      )}
    </>
  );
}
