"use client";

import { QuickInfoProvider } from "@/app/disciplinas/disciplinas-quick-info";
import { umDentre, useEstadoPersistido } from "@/components/estado-persistido";
import type { solicitacao, StatusSolicitacao, TipoSolicitacao } from "@/db/schema";
import type { InfoDisciplinasCurso } from "@/lib/disciplinas-info";
import type { Selecao } from "@/lib/solicitacoes";
import { useFiltrosPersistidos } from "./filtros-persistidos";
import { TabelaSolicitacoes } from "./tabela-solicitacoes";
import { VisaoDisciplinas } from "./visao-disciplinas";

type Solicitacao = typeof solicitacao.$inferSelect;
const ABAS = ["lista", "disciplinas"] as const;
type Aba = (typeof ABAS)[number];

/**
 * Alterna entre a listagem plana de solicitações e a visão agrupada por
 * disciplina (para priorizar quem inscrever quando há vagas remanescentes).
 * Os filtros de status/tipo (aplicados na query do servidor) valem para as
 * duas abas, já que ambas recebem a mesma lista já filtrada.
 *
 * Provê aqui — acima do modal de análise, e não dentro dele — a caixa de
 * informações rápidas das disciplinas: sendo o modal um descendente, cliques
 * na caixa (portada para o `body`, mas ainda filha deste nível na árvore
 * React) não borbulham até o fundo do modal e o fecham.
 */
export function SolicitacoesPainel({
  solicitacoes,
  statusSel,
  tipoSel,
  periodoPorMatricula,
  catalogoDisciplinas,
  infoDisciplinas,
  cursoSigla,
  cursoNome,
  semestreRotulo,
}: {
  /** Nome abreviado do curso e semestre exibido, no título da tabela. */
  cursoNome: string;
  semestreRotulo: string | null;
  solicitacoes: Solicitacao[];
  statusSel: Selecao<StatusSolicitacao>;
  tipoSel: Selecao<TipoSolicitacao>;
  periodoPorMatricula: Record<string, string>;
  catalogoDisciplinas: string[];
  infoDisciplinas: InfoDisciplinasCurso;
  cursoSigla: string;
}) {
  // Aba, filtros e ordenação seguem guardados entre visitas, para a pessoa
  // reencontrar a página exatamente na visão em que a deixou.
  const [aba, setAba] = useEstadoPersistido<Aba>(
    "fac:inscricoes:aba",
    "lista",
    umDentre(ABAS),
  );
  useFiltrosPersistidos();

  return (
    <QuickInfoProvider
      conjuntos={infoDisciplinas.conjuntos}
      equivalentesPorId={infoDisciplinas.equivalentesPorId}
      voltarUrl={`/inscricoes-periodicas?curso=${cursoSigla}`}
      cursoSigla={cursoSigla}
      detalheSobreposto
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          {(
            [
              ["lista", "Por solicitação"],
              ["disciplinas", "Por disciplina"],
            ] as const
          ).map(([valor, rotulo]) => (
            <button
              key={valor}
              type="button"
              onClick={() => setAba(valor)}
              className={`rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${
                aba === valor
                  ? "border-ufsj-gray bg-ufsj-gray font-bold text-surface"
                  : "border-ufsj-gray/40 text-ufsj-gray hover:border-ufsj-gray hover:text-ink"
              }`}
            >
              {rotulo}
            </button>
          ))}
        </div>

        {aba === "lista" ? (
          <TabelaSolicitacoes
            solicitacoes={solicitacoes}
            statusSel={statusSel}
            tipoSel={tipoSel}
            titulo={`Inscrição Periódica · ${cursoNome}${semestreRotulo ? ` · ${semestreRotulo}` : ""}`}
          />
        ) : (
          <VisaoDisciplinas
            solicitacoes={solicitacoes}
            periodoPorMatricula={periodoPorMatricula}
            catalogoDisciplinas={catalogoDisciplinas}
            statusSel={statusSel}
            tipoSel={tipoSel}
          />
        )}
      </div>
    </QuickInfoProvider>
  );
}
