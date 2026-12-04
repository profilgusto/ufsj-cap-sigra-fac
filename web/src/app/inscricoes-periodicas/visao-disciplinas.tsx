"use client";

import { useMemo, useState } from "react";
import { useBuscaUrl } from "@/components/use-busca-url";
import { RotuloDisciplina } from "@/app/disciplinas/disciplinas-quick-info";
import type { solicitacao, StatusSolicitacao, TipoSolicitacao } from "@/db/schema";
import {
  COR_STATUS,
  disciplinasMatriculaEstruturadas,
  ROTULO_STATUS,
  rotulosOptativas,
  type Selecao,
  tipoLabel,
} from "@/lib/solicitacoes";
import { umDentre, useEstadoPersistido } from "@/components/estado-persistido";
import { BotaoOrdenacao, DIRECOES, type Dir } from "@/components/ordenacao";
import {
  ChipToggle,
  IconeFunil,
  IconeLupa,
  PainelExpansivelDiv,
} from "@/components/filtros-toggle";
import { DetalheModal } from "./detalhe-modal";
import { FiltrosStatusTipo } from "./filtros-status-tipo";
import { ChipConcluida } from "./tabela-solicitacoes";

type Solicitacao = typeof solicitacao.$inferSelect;
const ORDENS = ["envio", "periodo"] as const;
type Ordem = (typeof ORDENS)[number];
const CAMPOS = ["prioridade", "discente", "periodo", "quando", "tipo", "status"] as const;
type Campo = (typeof CAMPOS)[number];

const fmtData = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

type Item = { s: Solicitacao; periodoIngresso: string };
type Grupo = { disciplina: string; itens: Item[] };

/**
 * Agrupa as solicitações por disciplina pretendida — uma solicitação com mais
 * de uma disciplina aparece em cada grupo correspondente. Reúne tanto as
 * disciplinas do curso (`disciplinasMatriculaEstruturadas`, já sem a
 * ambiguidade do split heurístico legado) quanto as optativas de outro curso.
 */
function agrupar(
  solicitacoes: Solicitacao[],
  periodoPorMatricula: Record<string, string>,
  catalogoDisciplinas: readonly string[],
): Grupo[] {
  const mapa = new Map<string, Item[]>();
  for (const s of solicitacoes) {
    const rotulos = [
      ...disciplinasMatriculaEstruturadas(s, catalogoDisciplinas),
      ...rotulosOptativas(s),
    ];
    const item: Item = { s, periodoIngresso: periodoPorMatricula[s.matricula] ?? "" };
    for (const rotulo of rotulos) {
      const lista = mapa.get(rotulo);
      if (lista) lista.push(item);
      else mapa.set(rotulo, [item]);
    }
  }
  return [...mapa.entries()]
    .map(([disciplina, itens]) => ({ disciplina, itens }))
    .sort(
      (a, b) =>
        b.itens.length - a.itens.length ||
        a.disciplina.localeCompare(b.disciplina, "pt-BR"),
    );
}

/**
 * Ordena os discentes de um grupo pela política de prioridade escolhida:
 * "envio" (quem solicitou primeiro) ou "periodo" (quem ingressou há mais
 * tempo). Em ambos os casos, semestre de ingresso desconhecido (discente fora
 * da lista sincronizada) vai para o fim, e o desempate é pela data de envio.
 */
function ordenarItens(itens: Item[], ordem: Ordem): Item[] {
  const copia = [...itens];
  copia.sort((a, b) => {
    if (ordem === "periodo") {
      const pa = a.periodoIngresso || "9999.9";
      const pb = b.periodoIngresso || "9999.9";
      if (pa !== pb) return pa < pb ? -1 : 1;
    }
    return a.s.criadoEm.getTime() - b.s.criadoEm.getTime();
  });
  return copia;
}

type ItemComPrioridade = Item & { prioridade: number };

/** Numera cada item pela política de prioridade escolhida antes de reordenar
 *  a exibição — assim o "#" sempre reflete a fila real, mesmo quando a
 *  tabela está sendo exibida ordenada por outra coluna. */
function comPrioridade(itens: Item[], ordem: Ordem): ItemComPrioridade[] {
  return ordenarItens(itens, ordem).map((item, i) => ({ ...item, prioridade: i + 1 }));
}

/** Ordena as linhas exibidas por uma das colunas da tabela, independente da
 *  prioridade — mesma lógica de clique/sentido da tabela em modo lista. */
function ordenarExibicao(
  itens: ItemComPrioridade[],
  campo: Campo,
  dir: Dir,
): ItemComPrioridade[] {
  const sinal = dir === "asc" ? 1 : -1;
  return [...itens].sort((a, b) => {
    switch (campo) {
      case "prioridade":
        return sinal * (a.prioridade - b.prioridade);
      case "discente":
        return sinal * a.s.nomeCompleto.localeCompare(b.s.nomeCompleto, "pt-BR");
      case "periodo": {
        const pa = a.periodoIngresso || "9999.9";
        const pb = b.periodoIngresso || "9999.9";
        return sinal * (pa < pb ? -1 : pa > pb ? 1 : 0);
      }
      case "quando":
        return sinal * (a.s.criadoEm.getTime() - b.s.criadoEm.getTime());
      case "tipo":
        return sinal * tipoLabel(a.s).localeCompare(tipoLabel(b.s), "pt-BR");
      case "status":
        return (
          sinal *
          ROTULO_STATUS[a.s.status].localeCompare(ROTULO_STATUS[b.s.status], "pt-BR")
        );
    }
  });
}

function BotaoOrdem({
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
      className={`rounded-full border px-3 py-1 text-sm ${
        ativo
          ? "border-ufsj-red font-bold text-accent"
          : "border-ufsj-gray/40 text-ufsj-gray hover:border-ufsj-red hover:text-accent"
      }`}
    >
      {children}
    </button>
  );
}

export function VisaoDisciplinas({
  solicitacoes,
  periodoPorMatricula,
  catalogoDisciplinas,
  statusSel,
  tipoSel,
}: {
  solicitacoes: Solicitacao[];
  periodoPorMatricula: Record<string, string>;
  catalogoDisciplinas: string[];
  statusSel: Selecao<StatusSolicitacao>;
  tipoSel: Selecao<TipoSolicitacao>;
}) {
  // Política de prioridade e ordenação guardadas entre visitas (ver
  // estado-persistido). A `busca` fica de fora: é consulta pontual, não uma
  // preferência de exibição.
  const [ordem, setOrdem] = useEstadoPersistido<Ordem>(
    "fac:inscricoes:disciplinas:prioridade",
    "envio",
    umDentre(ORDENS),
  );
  const [busca, setBusca] = useBuscaUrl();
  // Chip de busca: `null` = ninguém mexeu ainda, então a área acompanha se há
  // termo digitado (mesma convenção do chip de filtros).
  const buscaAtiva = busca.trim() !== "";
  const [abertoBusca, setAbertoBusca] = useState<boolean | null>(null);
  const buscaExpandida = abertoBusca ?? buscaAtiva;
  const [selecionadoId, setSelecionadoId] = useState<string | null>(null);
  // Filtros de status/tipo (mesma query do servidor da visão em lista). `null`
  // = ninguém mexeu no chip ainda, então a área acompanha se há filtro aplicado.
  const filtroAtivo = statusSel !== undefined || tipoSel !== undefined;
  const [abertoFiltros, setAbertoFiltros] = useState<boolean | null>(null);
  const filtrosExpandido = abertoFiltros ?? filtroAtivo;
  const [campo, setCampo] = useEstadoPersistido<Campo>(
    "fac:inscricoes:disciplinas:campo",
    "prioridade",
    umDentre(CAMPOS),
  );
  const [dir, setDir] = useEstadoPersistido<Dir>(
    "fac:inscricoes:disciplinas:dir",
    "asc",
    umDentre(DIRECOES),
  );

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

  // A fila do chip só governa a ordem visual quando a tabela está ordenada pela
  // coluna "#" (prioridade). Ao ordenar por outra coluna, os chips se apagam.
  const prioridadeVigente = campo === "prioridade";

  // Trocar a política de prioridade zera a ordenação por coluna: assim a fila
  // do chip volta a prevalecer, mesmo que o usuário tenha reordenado antes.
  function priorizarPor(o: Ordem) {
    setOrdem(o);
    setCampo("prioridade");
    setDir("asc");
  }

  const grupos = useMemo(
    () => agrupar(solicitacoes, periodoPorMatricula, catalogoDisciplinas),
    [solicitacoes, periodoPorMatricula, catalogoDisciplinas],
  );

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (!q) return grupos;
    return grupos.filter((g) => g.disciplina.toLowerCase().includes(q));
  }, [grupos, busca]);

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-ufsj-gray/30 bg-card shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-ufsj-gray">Priorizar por:</span>
            <BotaoOrdem
              ativo={prioridadeVigente && ordem === "envio"}
              onClick={() => priorizarPor("envio")}
            >
              Ordem de envio
            </BotaoOrdem>
            <BotaoOrdem
              ativo={prioridadeVigente && ordem === "periodo"}
              onClick={() => priorizarPor("periodo")}
            >
              Semestre de ingresso (mais veterano primeiro)
            </BotaoOrdem>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <ChipToggle
              rotulo="Busca disciplina"
              icone={<IconeLupa />}
              aberto={buscaExpandida}
              destacado={buscaAtiva}
              onClick={() => setAbertoBusca(!buscaExpandida)}
            />
            {/* Separa o chip de busca do de filtros, que age sobre a query do
                servidor — mesma leitura da barra da visão em lista. */}
            <div
              aria-hidden="true"
              className="mx-1 h-5 w-px flex-none bg-ufsj-gray/25"
            />
            <ChipToggle
              rotulo="Filtros"
              icone={<IconeFunil />}
              aberto={filtrosExpandido}
              destacado={filtroAtivo}
              onClick={() => setAbertoFiltros(!filtrosExpandido)}
            />
          </div>
        </div>
        <PainelExpansivelDiv expandido={buscaExpandida}>
          <div className="space-y-1.5">
            <span className="block text-xs font-medium uppercase tracking-wide text-ufsj-gray">
              Busca por disciplina
            </span>
            <input
              id="busca-disciplina"
              name="q"
              aria-label="Busca por disciplina"
              type="search"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Nome ou código da disciplina…"
              className="w-full max-w-md rounded border border-ufsj-gray/40 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ufsj-red/40"
            />
          </div>
        </PainelExpansivelDiv>
        <PainelExpansivelDiv expandido={filtrosExpandido}>
          <FiltrosStatusTipo statusSel={statusSel} tipoSel={tipoSel} />
        </PainelExpansivelDiv>
      </div>

      {filtrados.length === 0 && (
        <p className="rounded-lg border border-ufsj-gray/30 bg-card px-4 py-6 text-center text-ufsj-gray shadow-sm">
          Nenhuma disciplina encontrada para os filtros atuais.
        </p>
      )}

      {filtrados.map((g) => (
        <details
          key={g.disciplina}
          className="group rounded-lg border border-ufsj-gray/30 bg-card shadow-sm"
        >
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 marker:content-none">
            {/* O nome abre as informações da disciplina; o resto do cabeçalho
                continua expandindo/recolhendo o grupo. */}
            <RotuloDisciplina rotulo={g.disciplina} className="font-medium" />
            <span className="inline-flex items-center gap-1 rounded-full bg-ufsj-red/10 px-2.5 py-0.5 text-xs font-medium text-accent">
              {g.itens.length}{" "}
              {g.itens.length === 1 ? "solicitação" : "solicitações"}
              {/* Chevron indicando que o chip expande o grupo; gira ao abrir. */}
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="transition-transform group-open:rotate-180"
              >
                <path d="M6 9l6 6 6-6" />
              </svg>
            </span>
          </summary>
          <div className="overflow-x-auto border-t border-ufsj-gray/20">
            <table className="tabela-cards w-full text-sm">
              <thead className="border-b border-ufsj-gray/20 text-left text-ufsj-gray">
                <tr>
                  <th className="whitespace-nowrap px-4 py-2 font-medium">
                    <BotaoOrdenacao
                      ativo={campo === "prioridade"}
                      dir={dir}
                      onClick={() => ordenarPor("prioridade")}
                    >
                      #
                    </BotaoOrdenacao>
                  </th>
                  <th className="px-4 py-2 font-medium">
                    <BotaoOrdenacao
                      ativo={campo === "discente"}
                      dir={dir}
                      onClick={() => ordenarPor("discente")}
                    >
                      Discente
                    </BotaoOrdenacao>
                  </th>
                  <th className="whitespace-nowrap px-4 py-2 font-medium">
                    <BotaoOrdenacao
                      ativo={campo === "periodo"}
                      dir={dir}
                      onClick={() => ordenarPor("periodo")}
                    >
                      Semestre de ingresso
                    </BotaoOrdenacao>
                  </th>
                  <th className="whitespace-nowrap px-4 py-2 font-medium">
                    <BotaoOrdenacao
                      ativo={campo === "quando"}
                      dir={dir}
                      onClick={() => ordenarPor("quando")}
                    >
                      Quando
                    </BotaoOrdenacao>
                  </th>
                  <th className="px-4 py-2 font-medium">
                    <BotaoOrdenacao
                      ativo={campo === "tipo"}
                      dir={dir}
                      onClick={() => ordenarPor("tipo")}
                    >
                      Tipo
                    </BotaoOrdenacao>
                  </th>
                  <th className="px-4 py-2 font-medium">
                    <BotaoOrdenacao
                      ativo={campo === "status"}
                      dir={dir}
                      onClick={() => ordenarPor("status")}
                    >
                      Status
                    </BotaoOrdenacao>
                  </th>
                  <th className="px-4 py-2 col-desktop" />
                </tr>
              </thead>
              <tbody className="divide-y divide-ufsj-gray/15">
                {ordenarExibicao(comPrioridade(g.itens, ordem), campo, dir).map(
                  ({ s, periodoIngresso, prioridade }) => (
                    <tr
                      key={s.id}
                      className={`align-top ${s.respondidaEm ? "bg-ufsj-gray/10 opacity-60" : ""}`}
                    >
                      <td data-label="Prioridade" className="inline-mobile whitespace-nowrap px-4 py-3 text-ufsj-gray">
                        {prioridade}º
                      </td>
                      <td className="px-4 py-3">
                        {s.nomeCompleto}
                        <span className="block text-xs text-ufsj-gray">
                          {s.matricula} · {s.email}
                        </span>
                      </td>
                      <td data-label="Ingresso" className="whitespace-nowrap px-4 py-3">
                        {periodoIngresso || "—"}
                      </td>
                      <td data-label="Quando" className="whitespace-nowrap px-4 py-3 text-ufsj-gray">
                        {fmtData.format(s.criadoEm)}
                      </td>
                      <td data-label="Tipo" className="px-4 py-3">{tipoLabel(s)}</td>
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
                        <button
                          type="button"
                          onClick={() => setSelecionadoId(s.id)}
                          className="text-sm text-ufsj-red hover:underline"
                        >
                          Analisar →
                        </button>
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
        </details>
      ))}

      {selecionadoId && (
        <DetalheModal id={selecionadoId} onClose={() => setSelecionadoId(null)} />
      )}
    </div>
  );
}
