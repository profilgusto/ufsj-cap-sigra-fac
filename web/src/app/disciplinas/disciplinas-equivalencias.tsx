"use client";

import { useTransition } from "react";
import { useEditMode } from "@/components/edit-mode";
import { useQuickInfo } from "./disciplinas-quick-info";
import {
  normalizarNome,
  type ItemEquivalencia,
  type LinhaEquivalencia,
} from "./equivalencias";
import { ChipSelect } from "./nova/chip-select";
import { atualizarEquivalentes } from "./actions";

/** Disciplina candidata a equivalente (opção do editor inline). */
type Opcao = { id: string; nome: string };

/**
 * Editor inline (modo edição) das equivalentes de uma disciplina: um chip-select
 * das disciplinas do OUTRO currículo que grava a cada inclusão/remoção via
 * `atualizarEquivalentes`. A `key` no ChipSelect o remonta quando o conjunto
 * persistido muda (após a revalidação), mantendo-o em sincronia com o servidor.
 */
function EditorEquivalentes({
  disciplinaId,
  opcoes,
  atuais,
}: {
  disciplinaId: string;
  opcoes: Opcao[];
  atuais: ItemEquivalencia[];
}) {
  const [pending, startTransition] = useTransition();
  const idsAtuais = atuais.map((a) => a.id);
  return (
    <div className="mt-1 flex items-center gap-2">
      <ChipSelect
        key={[...idsAtuais].sort().join(",")}
        name={`eq-${disciplinaId}`}
        options={opcoes.map((o) => ({ value: o.id, label: o.nome }))}
        defaultValues={idsAtuais}
        multiple
        joinWith=","
        placeholder="+ equivalente"
        className="rounded border border-dashed border-ufsj-gray/40 px-2 py-1 text-xs"
        onChange={(ids) =>
          startTransition(() => atualizarEquivalentes(disciplinaId, ids))
        }
      />
      {pending && (
        <span className="shrink-0 text-xs text-ufsj-gray">salvando…</span>
      )}
    </div>
  );
}

/**
 * Renderiza os itens de uma célula. O nome de cada disciplina abre a caixa de
 * informações rápidas (reaproveitada do mapa). No modo edição, cada item ganha
 * o editor inline das suas equivalentes (do outro currículo).
 */
function CelulaItens({
  itens,
  opcoesOutroLado,
  equivalentesPorId,
  edicao,
}: {
  itens: ItemEquivalencia[];
  opcoesOutroLado: Opcao[];
  equivalentesPorId: Record<string, ItemEquivalencia[]>;
  edicao: boolean;
}) {
  const { abrir } = useQuickInfo();
  if (itens.length === 0) {
    return <span className="text-ufsj-gray/40">—</span>;
  }
  return (
    <ul className="space-y-2">
      {itens.map((item) => (
        <li key={item.id}>
          <div
            data-quick-info-trigger
            role="button"
            tabIndex={0}
            onClick={(e) => abrir(item.id, e)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                e.currentTarget.click();
              }
            }}
            className="-mx-4 -my-1 flex cursor-pointer items-baseline gap-2 px-4 py-1 transition-colors hover:bg-blue-500/15 focus-visible:bg-blue-500/15 focus-visible:outline-none"
          >
            <span className="text-left font-medium">{item.nome}</span>
            <span className="shrink-0 whitespace-nowrap text-xs text-ufsj-gray">
              CH {item.ch}
            </span>
          </div>
          {edicao && (
            <EditorEquivalentes
              disciplinaId={item.id}
              opcoes={opcoesOutroLado}
              atuais={equivalentesPorId[item.id] ?? []}
            />
          )}
        </li>
      ))}
    </ul>
  );
}

export function DisciplinasEquivalencias({
  grupos,
  opcoes2010,
  opcoes2023,
  equivalentesPorId,
  filtro = "",
  somenteLeitura = false,
}: {
  grupos: LinhaEquivalencia[];
  /** Disciplinas do PPC 2010 (opções ao editar uma disciplina de 2023). */
  opcoes2010: Opcao[];
  /** Disciplinas do PPC 2023 (opções ao editar uma disciplina de 2010). */
  opcoes2023: Opcao[];
  equivalentesPorId: Record<string, ItemEquivalencia[]>;
  filtro?: string;
  /** Portal público: nunca exibe o editor inline, mesmo com o modo edição salvo. */
  somenteLeitura?: boolean;
}) {
  const { enabled: edicaoLigada } = useEditMode();
  const edicao = edicaoLigada && !somenteLeitura;
  const termo = normalizarNome(filtro);
  const linhas = termo
    ? grupos.filter((linha) =>
        [...linha.antigos, ...linha.novos].some((item) =>
          normalizarNome(item.nome).includes(termo),
        ),
      )
    : grupos;

  return (
    <div className="space-y-3">
      <p className="text-sm text-ufsj-gray">
        Equivalência de disciplinas entre os currículos 2010 e 2023 (Tabela 2 do
        PPC 2023). Clique em uma disciplina para ver suas informações.
        {edicao
          ? " No modo edição, ajuste as equivalentes de cada disciplina abaixo do nome."
          : ""}
      </p>
      {termo && linhas.length === 0 && (
        <p className="text-sm text-ufsj-gray">
          Nenhuma equivalência encontrada para “{filtro.trim()}”.
        </p>
      )}
      <div
        className={`${edicao ? "" : "overflow-x-auto"} rounded-lg border border-ufsj-gray/30 bg-card shadow-sm ${
          linhas.length === 0 ? "hidden" : ""
        }`}
      >
        <table className="tabela-cards w-full table-fixed text-sm">
          <colgroup>
            <col className="w-[50%]" />
            <col className="w-[50%]" />
          </colgroup>
          <thead className="col-desktop">
            <tr className="border-b border-ufsj-gray/20 text-left text-xs uppercase tracking-wide text-ufsj-gray">
              <th className="px-4 py-3 font-semibold">Componente Curricular 2010</th>
              <th className="px-4 py-3 font-semibold">Componente Curricular 2023</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ufsj-gray/15">
            {linhas.map((linha, i) => (
              <tr key={i} className="align-top">
                <td data-label="PPC 2010" className="px-4 py-3">
                  <CelulaItens
                    itens={linha.antigos}
                    opcoesOutroLado={opcoes2023}
                    equivalentesPorId={equivalentesPorId}
                    edicao={edicao}
                  />
                </td>
                <td data-label="PPC 2023" className="px-4 py-3 md:border-l md:border-ufsj-gray/15">
                  <CelulaItens
                    itens={linha.novos}
                    opcoesOutroLado={opcoes2010}
                    equivalentesPorId={equivalentesPorId}
                    edicao={edicao}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
