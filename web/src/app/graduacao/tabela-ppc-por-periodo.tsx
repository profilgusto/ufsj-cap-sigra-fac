"use client";

import { useState, useTransition } from "react";
import { salvarPpcPorPeriodo } from "./cursos-actions";

export type PpcPorPeriodoCurso = {
  id: string;
  nome: string;
  periodos: number;
  /** PPCs do curso, com a vigência atual (NULL = todos os períodos). */
  ppcs: { ano: number; vigenteDe: number | null; vigenteAte: number | null }[];
};

/**
 * Qual PPC rege cada período, a partir da vigência dos PPCs. Período sem faixa
 * que o cubra (ou PPC com vigência NULL) cai no PPC mais recente.
 */
export function ppcPorPeriodo(
  curso: PpcPorPeriodoCurso,
): (number | null)[] {
  const anos = [...curso.ppcs]
    .map((p) => p.ano)
    .sort((a, b) => b - a);
  const maisRecente = anos[0] ?? null;

  return Array.from({ length: curso.periodos }, (_, i) => {
    const p = i + 1;
    for (const ppc of curso.ppcs) {
      if (ppc.vigenteDe !== null && p < ppc.vigenteDe) continue;
      if (ppc.vigenteAte !== null && p > ppc.vigenteAte) continue;
      // Primeira faixa que cobre o período (NULL cobre todos).
      return ppc.ano;
    }
    return maisRecente;
  });
}

export function TabelaPpcPorPeriodo({
  cursos,
}: {
  cursos: PpcPorPeriodoCurso[];
}) {
  const [pendenteId, setPendenteId] = useState<string | null>(null);
  const [, iniciar] = useTransition();

  const maxPeriodos = cursos.reduce(
    (m, c) => Math.max(m, c.periodos),
    0,
  );

  function trocar(curso: PpcPorPeriodoCurso, periodo: number, ano: number) {
    const anos = ppcPorPeriodo(curso);
    anos[periodo - 1] = ano;
    setPendenteId(curso.id);
    iniciar(async () => {
      await salvarPpcPorPeriodo(
        curso.id,
        anos.map((a) => a ?? 0),
      );
      setPendenteId(null);
    });
  }

  return (
    <div className="space-y-2">
      <p className="text-sm text-ufsj-gray">
        Selecione, para cada período, o PPC vigente. Alterar uma célula desloca
        a fronteira entre os blocos de PPC — eles permanecem contíguos, do 1º
        ao último período.
      </p>
      <div className="overflow-x-auto rounded-lg border border-ufsj-gray/30 bg-card shadow-sm">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-ufsj-gray/20 text-left text-xs uppercase tracking-wide text-ufsj-gray">
              <th className="sticky left-0 bg-card px-4 py-3 font-semibold">
                Curso
              </th>
              {Array.from({ length: maxPeriodos }, (_, i) => (
                <th
                  key={i}
                  className="whitespace-nowrap px-2 py-3 text-center font-semibold"
                >
                  {i + 1}º
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-ufsj-gray/15">
            {cursos.map((curso) => {
              const anos = ppcPorPeriodo(curso);
              const opcoes = [...curso.ppcs]
                .map((p) => p.ano)
                .sort((a, b) => b - a);
              return (
                <tr key={curso.id} className="align-middle">
                  <td className="sticky left-0 bg-card px-4 py-2 font-medium">
                    {curso.nome}
                  </td>
                  {Array.from({ length: maxPeriodos }, (_, i) => {
                    if (i >= curso.periodos) return <td key={i} />;
                    const ano = anos[i];
                    return (
                      <td key={i} className="px-2 py-2 text-center">
                        {opcoes.length === 0 ? (
                          <span className="text-ufsj-gray/70">—</span>
                        ) : (
                          <select
                            value={ano ?? ""}
                            disabled={pendenteId === curso.id}
                            aria-label={`${curso.nome}, período ${i + 1}`}
                            onChange={(e) =>
                              trocar(curso, i + 1, Number(e.target.value))
                            }
                            className="rounded border border-ufsj-gray/40 px-2 py-1 text-xs text-ink"
                          >
                            {opcoes.map((o) => (
                              <option key={o} value={o}>
                                PPC{o}
                              </option>
                            ))}
                          </select>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
