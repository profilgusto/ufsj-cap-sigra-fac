"use client";

import { FiltrosToggle } from "@/components/filtros-toggle";
import { useEstadoPersistido } from "@/components/estado-persistido";
import type { StatusFeedback } from "@/db/schema";
import { ROTULO_STATUS } from "@/lib/feedback";
import { LinhaFeedback, type FeedbackLinha } from "./linha-feedback";

const STATUS = Object.keys(ROTULO_STATUS) as StatusFeedback[];

type Filtro = "todos" | StatusFeedback;

const ehFiltro = (v: unknown) =>
  v === "todos" || STATUS.some((s) => s === v);

function ChipFiltro({
  ativo,
  onClick,
  children,
}: {
  ativo: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-4 py-1.5 text-sm ${
        ativo
          ? "border-ufsj-red dark:border-accent font-bold text-accent"
          : "border-ufsj-gray/30 dark:border-ufsj-gray/50 text-ufsj-gray/70 dark:text-ufsj-gray hover:border-ufsj-red hover:text-accent"
      }`}
    >
      {children}
    </button>
  );
}

/**
 * Tabela de feedbacks. O chip "Filtros" da linha de título expande os chips de
 * estado (Todos / Recebido / Em tratamento / Finalizado); a escolha fica salva
 * no navegador.
 */
export function TabelaFeedbacks({
  feedbacks,
}: {
  feedbacks: FeedbackLinha[];
}) {
  const [filtro, setFiltro] = useEstadoPersistido<Filtro>(
    "feedbacks:filtro-estado",
    "recebido",
    ehFiltro,
  );

  const contagem = (s: StatusFeedback) =>
    feedbacks.filter((f) => f.status === s).length;
  const linhas =
    filtro === "todos" ? feedbacks : feedbacks.filter((f) => f.status === filtro);

  return (
    <div className="overflow-x-auto rounded-lg border border-ufsj-gray/30 bg-card shadow-sm">
      <table className="w-full text-sm">
        <thead>
          <FiltrosToggle
            titulo="Feedbacks"
            colSpan={4}
            ativo={filtro !== "todos"}
          >
            <div className="space-y-1.5 text-center">
              <span className="block text-xs font-medium uppercase tracking-wide text-ufsj-gray">
                Filtros - Estado
              </span>
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <ChipFiltro
                  ativo={filtro === "todos"}
                  onClick={() => setFiltro("todos")}
                >
                  Todos ({feedbacks.length})
                </ChipFiltro>
                {STATUS.map((s) => (
                  <ChipFiltro
                    key={s}
                    ativo={filtro === s}
                    onClick={() => setFiltro(s)}
                  >
                    {ROTULO_STATUS[s]} ({contagem(s)})
                  </ChipFiltro>
                ))}
              </div>
            </div>
          </FiltrosToggle>
          <tr className="border-b border-ufsj-gray/20 text-left text-ufsj-gray">
            <th className="px-4 py-3 font-medium">Quando</th>
            <th className="px-4 py-3 font-medium">Quem</th>
            <th className="px-4 py-3 font-medium">Assunto</th>
            <th className="px-4 py-3 font-medium">Estado</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ufsj-gray/15">
          {linhas.map((f) => (
            <LinhaFeedback key={f.id} f={f} />
          ))}
          {linhas.length === 0 && (
            <tr>
              <td colSpan={4} className="px-4 py-6 text-center text-ufsj-gray">
                Nenhum feedback para este filtro.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
