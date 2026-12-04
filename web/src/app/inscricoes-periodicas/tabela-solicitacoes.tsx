"use client";

import { useMemo, useState } from "react";
import { useBuscaUrl } from "@/components/use-busca-url";
import { umDentre, useEstadoPersistido } from "@/components/estado-persistido";
import { BotaoOrdenacao, DIRECOES, type Dir } from "@/components/ordenacao";
import type { solicitacao, StatusSolicitacao, TipoSolicitacao } from "@/db/schema";
import {
  COR_STATUS,
  type Selecao,
  ROTULO_STATUS,
  tipoLabel,
} from "@/lib/solicitacoes";
import { FiltrosToggle } from "@/components/filtros-toggle";
import { useToast } from "@/components/toast";
import { AcoesSolicitacao } from "./acoes-solicitacao";
import { DetalheModal } from "./detalhe-modal";
import { FiltrosStatusTipo } from "./filtros-status-tipo";

type Solicitacao = typeof solicitacao.$inferSelect;

const CAMPOS = ["quando", "discente", "tipo", "status"] as const;
type Campo = (typeof CAMPOS)[number];

const fmtData = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

/** Remove acentos e caixa para uma busca tolerante a diacríticos. */
function normalizar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/** Símbolo discreto ao lado do nome indicando que a coordenação identificou
 *  o discente como possuindo necessidades especiais — dado sensível, por
 *  isso um ícone apagado com texto só no tooltip/leitor de tela, não um
 *  rótulo visível como os demais chips. */
function MarcaNecessidadesEspeciais() {
  return (
    <span
      title="Discente com necessidades especiais"
      aria-label="Discente com necessidades especiais"
      className="inline-flex h-4 w-4 flex-none items-center justify-center rounded-full border border-ufsj-gray/40 text-ufsj-gray/70"
    >
      {/* Peça de quebra-cabeça (neurodivergência) — traçado só com linhas,
       *  sem preenchimento, pra não depender da cor de fundo (tema claro/escuro). */}
      <svg
        width="10"
        height="10"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M5 5 H9 A2.2 2.2 0 0 1 13.4 5 H19 V9 A2.2 2.2 0 0 0 19 13.4 V19 H5 Z" />
      </svg>
    </span>
  );
}

/** Chip discreto ao lado do status indicando que o parecer já foi concluído
 *  e o discente notificado por email — mais apagado que os chips de status. */
export function ChipConcluida() {
  return (
    <span className="rounded-full border border-ufsj-gray/30 px-2 py-0.5 text-xs font-medium text-ufsj-gray">
      Concluída
    </span>
  );
}

export function TabelaSolicitacoes({
  solicitacoes,
  statusSel,
  tipoSel,
}: {
  solicitacoes: Solicitacao[];
  statusSel: Selecao<StatusSolicitacao>;
  tipoSel: Selecao<TipoSolicitacao>;
}) {
  const filtroAtivo = statusSel !== undefined || tipoSel !== undefined;

  // Ordenação guardada por página (ver estado-persistido): ao voltar para
  // /inscricoes-periodicas a tabela reaparece como a pessoa a deixou.
  const [campo, setCampo] = useEstadoPersistido<Campo>(
    "fac:inscricoes:lista:campo",
    "quando",
    umDentre(CAMPOS),
  );
  const [dir, setDir] = useEstadoPersistido<Dir>(
    "fac:inscricoes:lista:dir",
    "desc",
    umDentre(DIRECOES),
  );
  const [selecionadoId, setSelecionadoId] = useState<string | null>(null);
  // Aviso de salvamento automático do rascunho ao fechar o modal de análise.
  const { notificar, toast } = useToast();
  // Busca por discente (nome/matrícula/email). Só filtra a lista já carregada.
  const [busca, setBusca] = useBuscaUrl();

  // Clicar num campo já ativo inverte o sentido; num novo campo, assume o
  // sentido padrão (quando mais recente primeiro, os demais A→Z).
  function ordenarPor(c: Campo) {
    if (c === campo) {
      setDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setCampo(c);
      setDir(c === "quando" ? "desc" : "asc");
    }
  }

  const ordenadas = useMemo(() => {
    const termo = normalizar(busca.trim());
    const filtradas = termo
      ? solicitacoes.filter((s) =>
          normalizar(`${s.nomeCompleto} ${s.matricula} ${s.email}`).includes(
            termo,
          ),
        )
      : solicitacoes;

    const sinal = dir === "asc" ? 1 : -1;

    return [...filtradas].sort((a, b) => {
      switch (campo) {
        case "quando":
          return sinal * (a.criadoEm.getTime() - b.criadoEm.getTime());
        case "discente":
          return sinal * a.nomeCompleto.localeCompare(b.nomeCompleto, "pt-BR");
        case "tipo":
          return sinal * tipoLabel(a).localeCompare(tipoLabel(b), "pt-BR");
        case "status":
          return (
            sinal *
            ROTULO_STATUS[a.status].localeCompare(ROTULO_STATUS[b.status], "pt-BR")
          );
      }
    });
  }, [solicitacoes, campo, dir, busca]);

  return (
    <>
      <div className="overflow-x-auto rounded-lg border border-ufsj-gray/30 bg-card shadow-sm">
        <table className="tabela-cards w-full text-sm">
          <thead className="border-b border-ufsj-gray/20 text-left text-ufsj-gray">
            <FiltrosToggle
              titulo="Solicitações recebidas"
              colSpan={6}
              ativo={filtroAtivo}
              busca={{
                rotulo: "Busca discente",
                ativo: busca.trim() !== "",
                children: (
                  <div className="space-y-1.5">
                    <span className="block text-xs font-medium uppercase tracking-wide text-ufsj-gray">
                      Busca por discente
                    </span>
                    <input
                      id="busca-discente"
                      name="q"
                      aria-label="Busca por discente"
                      type="search"
                      value={busca}
                      onChange={(e) => setBusca(e.target.value)}
                      placeholder="Nome, matrícula ou e-mail do discente…"
                      className="w-full max-w-md rounded border border-ufsj-gray/40 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ufsj-red/40"
                    />
                  </div>
                ),
              }}
            >
              <FiltrosStatusTipo statusSel={statusSel} tipoSel={tipoSel} />
            </FiltrosToggle>
            <tr>
              <th className="whitespace-nowrap px-4 py-3 font-medium col-desktop">
                Protocolo
              </th>
              <th className="whitespace-nowrap px-4 py-3 font-medium">
                <BotaoOrdenacao
                  ativo={campo === "quando"}
                  dir={dir}
                  onClick={() => ordenarPor("quando")}
                >
                  Quando
                </BotaoOrdenacao>
              </th>
              <th className="px-4 py-3 font-medium">
                <BotaoOrdenacao
                  ativo={campo === "discente"}
                  dir={dir}
                  onClick={() => ordenarPor("discente")}
                >
                  Discente
                </BotaoOrdenacao>
              </th>
              <th className="px-4 py-3 font-medium">
                <BotaoOrdenacao
                  ativo={campo === "tipo"}
                  dir={dir}
                  onClick={() => ordenarPor("tipo")}
                >
                  Tipo
                </BotaoOrdenacao>
              </th>
              <th className="px-4 py-3 font-medium">
                <BotaoOrdenacao
                  ativo={campo === "status"}
                  dir={dir}
                  onClick={() => ordenarPor("status")}
                >
                  Status
                </BotaoOrdenacao>
              </th>
              <th className="px-4 py-3 col-desktop" />
            </tr>
          </thead>
          <tbody className="divide-y divide-ufsj-gray/15">
            {ordenadas.map((s) => (
              <tr
                key={s.id}
                className={`align-top ${s.respondidaEm ? "bg-ufsj-gray/10 opacity-60" : ""}`}
              >
                <td data-label="Protocolo" className="inline-mobile whitespace-nowrap px-4 py-3 font-mono text-xs">
                  <button
                    type="button"
                    onClick={() => setSelecionadoId(s.id)}
                    className="text-ufsj-red hover:underline"
                  >
                    {s.protocolo}
                  </button>
                </td>
                <td className="inline-mobile whitespace-nowrap px-4 py-3 text-ufsj-gray">
                  {fmtData.format(s.criadoEm)}
                </td>
                <td className="px-4 py-3">
                  <span className="inline-flex items-center gap-1.5">
                    {s.nomeCompleto}
                    {s.necessidadesEspeciais && <MarcaNecessidadesEspeciais />}
                  </span>
                  <span className="block text-xs text-ufsj-gray">
                    {s.matricula} · {s.email}
                  </span>
                </td>
                <td data-label="Tipo" className="px-4 py-3">
                  <span
                    title={tipoLabel(s)}
                    className="line-clamp-2 max-w-xs"
                  >
                    {tipoLabel(s)}
                  </span>
                </td>
                <td data-label="Status" className="whitespace-nowrap px-4 py-3">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${COR_STATUS[s.status]}`}
                    >
                      {ROTULO_STATUS[s.status]}
                    </span>
                    {s.respondidaEm && <ChipConcluida />}
                  </div>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right">
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setSelecionadoId(s.id)}
                      className="text-sm text-ufsj-red hover:underline"
                    >
                      Analisar →
                    </button>
                    <AcoesSolicitacao
                      solicitacaoId={s.id}
                      protocolo={s.protocolo}
                      nomeCompleto={s.nomeCompleto}
                    />
                  </div>
                </td>
              </tr>
            ))}
            {ordenadas.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-ufsj-gray">
                  Nenhuma solicitação para este filtro.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {selecionadoId && (
        <DetalheModal
          id={selecionadoId}
          onClose={() => setSelecionadoId(null)}
          onAutoSalvo={(nome) =>
            notificar(
              `O conteúdo rascunho da solicitação de ${nome} foi salvo automaticamente.`,
              "sucesso",
            )
          }
        />
      )}
      {toast}
    </>
  );
}
