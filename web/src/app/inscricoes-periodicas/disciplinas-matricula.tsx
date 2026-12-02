"use client";

import { useState } from "react";
import { RotuloDisciplina } from "@/app/disciplinas/disciplinas-quick-info";
import { nomeDisciplinaParaCopia } from "@/lib/solicitacoes";
import { alternarDisciplinaMatriculada } from "./actions";
import { BotaoCopiar } from "./botao-copiar";

/**
 * Uma disciplina por linha, com checkbox indicando se o discente foi
 * efetivamente matriculado nela — marcado pela coordenação durante a análise
 * e considerado no email de parecer ao concluir (ver `concluirENotificar`).
 * Salva a cada clique (otimista); a fonte de verdade para o email é sempre o
 * banco no momento do envio, não este estado local.
 */
export function DisciplinasMatricula({
  solicitacaoId,
  disciplinas,
  confirmadas,
}: {
  solicitacaoId: string;
  disciplinas: string[];
  confirmadas: string[];
}) {
  const [marcadas, setMarcadas] = useState(() => new Set(confirmadas));

  function alternar(disciplina: string) {
    const matriculada = !marcadas.has(disciplina);
    setMarcadas((atual) => {
      const proximo = new Set(atual);
      if (matriculada) proximo.add(disciplina);
      else proximo.delete(disciplina);
      return proximo;
    });
    void alternarDisciplinaMatriculada(solicitacaoId, disciplina, matriculada);
  }

  return (
    <ul className="mt-1 space-y-1.5">
      {/* O nome não fica dentro do <label>: clicá-lo abre as informações da
          disciplina, e só a caixa de seleção alterna a matrícula. */}
      {disciplinas.map((d) => (
        <li key={d} className="flex items-start gap-2">
          <input
            type="checkbox"
            aria-label={`Matriculado em ${d}`}
            checked={marcadas.has(d)}
            onChange={() => alternar(d)}
            className="mt-1 h-4 w-4 flex-none cursor-pointer accent-ufsj-red"
          />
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
  );
}
