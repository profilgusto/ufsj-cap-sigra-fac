"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { StatusSolicitacao, TipoSolicitacao } from "@/db/schema";
import {
  type Selecao,
  ROTULO_STATUS,
  serializeSelecao,
  STATUS_ABERTOS,
  STATUS_FINAIS,
  TIPO_CURTO,
  TODOS_STATUS,
  TODOS_TIPOS,
} from "@/lib/solicitacoes";

/** Monta a URL da tabela para a combinação de seleções dada, preservando o
 *  curso e o semestre dos seletores (`?curso=<sigla>&semestre=<ano>-<n>`) —
 *  sem eles a página cairia no curso/semestre padrão a cada clique num chip. */
function href(
  statusSel: Selecao<StatusSolicitacao>,
  tipoSel: Selecao<TipoSolicitacao>,
  curso: string | null,
  semestre: string | null,
): string {
  const params = new URLSearchParams();
  if (curso) params.set("curso", curso);
  if (semestre) params.set("semestre", semestre);
  const status = serializeSelecao(statusSel);
  const tipo = serializeSelecao(tipoSel);
  if (status !== undefined) params.set("status", status);
  if (tipo !== undefined) params.set("tipo", tipo);
  const qs = params.toString();
  return qs ? `/inscricoes-periodicas?${qs}` : "/inscricoes-periodicas";
}

/** Ignora ordem: compara duas listas como conjuntos. */
function mesmoConjunto<T>(a: readonly T[], b: readonly T[]): boolean {
  return a.length === b.length && a.every((v) => b.includes(v));
}

function Pill({
  href,
  ativo,
  children,
}: {
  href: string;
  ativo: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={`rounded-full border px-2.5 py-0.5 text-xs transition-colors ${
        ativo
          ? "border-ufsj-gray bg-ufsj-gray font-bold text-surface"
          : "border-ufsj-gray/30 bg-transparent text-ink hover:bg-ufsj-gray/10"
      }`}
    >
      {children}
    </Link>
  );
}

/** Chip coringa (Todos/Nenhum/atalhos de status): mesma lógica do Pill, porém
 *  discreto — não compete visualmente com os chips de valores da categoria. */
function PillCoringa({
  href,
  ativo,
  children,
}: {
  href: string;
  ativo: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={`rounded-full border px-2 py-0.5 text-xs transition-colors ${
        ativo
          ? "border-ufsj-gray bg-ufsj-gray font-bold text-surface"
          : "border-ufsj-gray/30 bg-transparent text-ink hover:bg-ufsj-gray/10"
      }`}
    >
      {children}
    </Link>
  );
}

/** Alterna um valor dentro da seleção atual (undefined = todos marcados). */
function alternar<T extends string>(
  atual: Selecao<T>,
  todos: readonly T[],
  valor: T,
): T[] {
  const marcados = atual ?? todos;
  return marcados.includes(valor)
    ? marcados.filter((v) => v !== valor)
    : todos.filter((v) => marcados.includes(v) || v === valor);
}

/**
 * Painel de chips que filtra as solicitações por tipo e status. Os filtros são
 * aplicados na query do servidor (via URL), então valem para as duas abas —
 * por isso o componente é compartilhado entre a visão em lista e a por
 * disciplina. Preserva `?curso=` e `?semestre=` dos seletores em cada link.
 */
export function FiltrosStatusTipo({
  statusSel,
  tipoSel,
}: {
  statusSel: Selecao<StatusSolicitacao>;
  tipoSel: Selecao<TipoSolicitacao>;
}) {
  const searchParams = useSearchParams();
  const cursoParam = searchParams.get("curso");
  const semestreParam = searchParams.get("semestre");
  const link = (
    status: Selecao<StatusSolicitacao>,
    tipo: Selecao<TipoSolicitacao>,
  ) => href(status, tipo, cursoParam, semestreParam);

  const statusMarcados = statusSel ?? TODOS_STATUS;
  const tipoMarcados = tipoSel ?? TODOS_TIPOS;

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <span className="text-xs font-medium uppercase tracking-wide text-ufsj-gray">
          Tipo de solicitação
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-none items-center gap-1.5">
            <PillCoringa
              href={link(statusSel, undefined)}
              ativo={tipoSel === undefined}
            >
              Todos
            </PillCoringa>
            <PillCoringa
              href={link(statusSel, [])}
              ativo={tipoSel !== undefined && tipoSel.length === 0}
            >
              Nenhum
            </PillCoringa>
          </div>
          <div className="h-5 w-px flex-none bg-ufsj-gray/25" />
          {TODOS_TIPOS.map((t) => (
            <Pill
              key={t}
              href={link(statusSel, alternar(tipoSel, TODOS_TIPOS, t))}
              ativo={tipoMarcados.includes(t)}
            >
              {TIPO_CURTO[t]}
            </Pill>
          ))}
        </div>
      </div>
      <div className="space-y-1.5">
        <span className="text-xs font-medium uppercase tracking-wide text-ufsj-gray">
          Status
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-none items-center gap-1.5">
            <PillCoringa
              href={link(undefined, tipoSel)}
              ativo={statusSel === undefined}
            >
              Todos
            </PillCoringa>
            <PillCoringa
              href={link([], tipoSel)}
              ativo={statusSel !== undefined && statusSel.length === 0}
            >
              Nenhum
            </PillCoringa>
            <PillCoringa
              href={link(STATUS_ABERTOS, tipoSel)}
              ativo={
                statusSel !== undefined &&
                mesmoConjunto(statusSel, STATUS_ABERTOS)
              }
            >
              Em aberto
            </PillCoringa>
            <PillCoringa
              href={link(STATUS_FINAIS, tipoSel)}
              ativo={
                statusSel !== undefined &&
                mesmoConjunto(statusSel, STATUS_FINAIS)
              }
            >
              Finalizadas
            </PillCoringa>
          </div>
          <div className="h-5 w-px flex-none bg-ufsj-gray/25" />
          {TODOS_STATUS.map((s) => (
            <Pill
              key={s}
              href={link(alternar(statusSel, TODOS_STATUS, s), tipoSel)}
              ativo={statusMarcados.includes(s)}
            >
              {ROTULO_STATUS[s]}
            </Pill>
          ))}
        </div>
      </div>
    </div>
  );
}
