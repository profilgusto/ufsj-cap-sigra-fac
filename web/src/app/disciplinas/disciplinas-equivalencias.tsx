"use client";

import { useState, useTransition } from "react";
import { BuscaExpansivel } from "@/components/busca-expansivel";
import { ChipCoringa } from "@/components/chips-filtro";
import { FiltrosToggle } from "@/components/filtros-toggle";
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
            className="-mx-4 -my-1 flex cursor-pointer items-baseline gap-2 px-4 py-1 focus-visible:bg-titulo-tabela focus-visible:outline-none"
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
  opcoesAntigo,
  opcoesNovo,
  equivalentesPorId,
  filtro = "",
  onFiltro,
  cursoNome,
  anoAntigo,
  anoNovo,
  somenteLeitura = false,
}: {
  /** Atualiza a busca (o texto vive no componente pai, compartilhado com a URL). */
  onFiltro: (v: string) => void;
  /** Nome abreviado do curso, no título da tabela. */
  cursoNome: string;
  /** Anos dos dois PPCs cruzados (null: o curso só tem um PPC). */
  anoAntigo: number | null;
  anoNovo: number | null;
  grupos: LinhaEquivalencia[];
  /** Disciplinas do PPC antigo (opções ao editar uma disciplina do novo). */
  opcoesAntigo: Opcao[];
  /** Disciplinas do PPC novo (opções ao editar uma disciplina do antigo). */
  opcoesNovo: Opcao[];
  equivalentesPorId: Record<string, ItemEquivalencia[]>;
  filtro?: string;
  /** Portal público: nunca exibe o editor inline, mesmo com o modo edição salvo. */
  somenteLeitura?: boolean;
}) {
  const { enabled: edicaoLigada } = useEditMode();
  const edicao = edicaoLigada && !somenteLeitura;
  const termo = normalizarNome(filtro);
  // Filtro (não persistido): linhas sem par em um dos currículos.
  const [situacao, setSituacao] = useState<"todas" | "sem2010" | "sem2023">(
    "todas",
  );
  const linhas = grupos.filter(
    (linha) =>
      (situacao === "todas" ||
        (situacao === "sem2010"
          ? linha.antigos.length === 0
          : linha.novos.length === 0)) &&
      (!termo ||
        [...linha.antigos, ...linha.novos].some((item) =>
          normalizarNome(item.nome).includes(termo),
        )),
  );

  return (
    <div className="space-y-3">
      <p className="text-sm text-ufsj-gray">
        {anoAntigo && anoNovo
          ? `Equivalência de disciplinas entre os currículos ${anoAntigo} e ${anoNovo} (tabela de equivalências do PPC ${anoNovo}).`
          : "Este curso tem apenas um PPC cadastrado; não há currículos para cruzar."}{" "}
        Clique em uma disciplina para ver suas informações.
        {edicao
          ? " No modo edição, ajuste as equivalentes de cada disciplina abaixo do nome."
          : ""}
      </p>
      <div
        className={`${edicao ? "" : "overflow-x-auto"} rounded-lg border border-ufsj-gray/30 bg-card shadow-sm`}
      >
        <table className="tabela-cards w-full table-fixed text-sm">
          <colgroup>
            <col className="w-[50%]" />
            <col className="w-[50%]" />
          </colgroup>
          <thead>
            <FiltrosToggle
              tituloDestacado
              titulo={`Equivalências · ${cursoNome}${anoAntigo && anoNovo ? ` · ${anoAntigo} ↔ ${anoNovo}` : ""}`}
              colSpan={2}
              ativo={situacao !== "todas"}
              aoFecharFiltros={() => setSituacao("todas")}
              buscaTitulo={
                <BuscaExpansivel
                  valor={filtro}
                  onChange={onFiltro}
                  rotulo="Buscar disciplina"
                  placeholder="Buscar disciplina pelo nome…"
                  larguraAberta="w-[min(18rem,calc(100vw-4rem))]"
                />
              }
            >
              <div className="space-y-1.5 text-center">
                <span className="block text-xs font-medium uppercase tracking-wide text-ufsj-gray">
                  Filtros - Correspondência
                </span>
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  <ChipCoringa
                    ativo={situacao === "todas"}
                    onClick={() => setSituacao("todas")}
                  >
                    Todas
                  </ChipCoringa>
                  <ChipCoringa
                    ativo={situacao === "sem2023"}
                    onClick={() => setSituacao("sem2023")}
                  >
                    Sem equivalente em {anoNovo}
                  </ChipCoringa>
                  <ChipCoringa
                    ativo={situacao === "sem2010"}
                    onClick={() => setSituacao("sem2010")}
                  >
                    Sem equivalente em {anoAntigo}
                  </ChipCoringa>
                </div>
              </div>
            </FiltrosToggle>
            <tr className="col-desktop border-b border-ufsj-gray/20 text-left text-xs uppercase tracking-wide text-ufsj-gray">
              <th className="px-4 py-3 font-semibold">Componente Curricular {anoAntigo}</th>
              <th className="px-4 py-3 font-semibold">Componente Curricular {anoNovo}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ufsj-gray/15">
            {linhas.length === 0 && (
              <tr>
                <td colSpan={2} className="px-4 py-6 text-center text-ufsj-gray">
                  {termo
                    ? `Nenhuma equivalência encontrada para “${filtro.trim()}”.`
                    : "Nenhuma equivalência encontrada."}
                </td>
              </tr>
            )}
            {linhas.map((linha, i) => (
              // O hover destaca a linha inteira (todas as disciplinas dos dois
              // lados da equivalência), não só a disciplina sob o mouse.
              <tr
                key={i}
                className="align-top transition-colors hover:bg-titulo-tabela"
              >
                <td data-label={`PPC ${anoAntigo}`} className="px-4 py-3">
                  <CelulaItens
                    itens={linha.antigos}
                    opcoesOutroLado={opcoesNovo}
                    equivalentesPorId={equivalentesPorId}
                    edicao={edicao}
                  />
                </td>
                <td data-label={`PPC ${anoNovo}`} className="px-4 py-3 md:border-l md:border-ufsj-gray/15">
                  <CelulaItens
                    itens={linha.novos}
                    opcoesOutroLado={opcoesAntigo}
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
