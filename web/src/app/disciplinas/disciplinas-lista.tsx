"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState, useTransition, type ReactNode } from "react";
import { useBuscaUrl } from "@/components/use-busca-url";
import { DisciplinasMapa, LegendaMapa } from "./disciplinas-mapa";
import { DisciplinasEquivalencias } from "./disciplinas-equivalencias";
import { candidatasDe, type Candidata } from "./requisitos";
import type { ItemEquivalencia, LinhaEquivalencia } from "./equivalencias";
import {
  LinhaDisciplina,
  QuickInfoProvider,
  TextoComDisciplinas,
  type ConjuntoDisciplinas,
  type Disciplina as DisciplinaInfo,
} from "./disciplinas-quick-info";
import { BuscaExpansivel } from "@/components/busca-expansivel";
import { Chip, ChipCoringa } from "@/components/chips-filtro";
import { FiltrosToggle } from "@/components/filtros-toggle";
import { ModalConfirmacao } from "@/components/modal-confirmacao";
import { excluirDisciplina } from "./actions";
import { ehDisciplinaOptativa } from "@/lib/disciplina-optativa";
import { useModoDisciplinas } from "./disciplinas-acoes";

type Visao = "lista" | "mapa" | "equivalencias";

type Disciplina = {
  id: string;
  componenteCurricular: string;
  periodo: string;
  chTotal: number;
  chTeorica: number | null;
  chPratica: number | null;
  unidadeAcademica: string;
  revisado: boolean;
  natureza: string;
  preRequisito: string;
  correquisito: string;
};

type Ppc = { id: string; ano: number };

/** Ordena "1º" < "2º" < ... < "10º"; períodos não numéricos vão para o fim. */
function ordemPeriodo(p: string): number {
  const n = parseInt(p, 10);
  return Number.isNaN(n) ? 999 : n;
}

/**
 * Chave do grupo de período: o dado traz as optativas como "–", "-" ou
 * "Optativa" conforme o PPC; na lista todas viram um único grupo "Optativas".
 */
function grupoDoPeriodo(p: string): string {
  return /^\d/.test(p) ? p : "Optativas";
}

/** Normaliza para busca acento-insensível e caixa-insensível. */
function normalizar(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/**
 * Departamento responsável por uma disciplina. As disciplinas de 2010 só
 * registram o campus ("Campus Alto Paraopeba"), então o departamento é
 * inferido no servidor a partir da unidade acadêmica da sua equivalente no PPC
 * 2023 (`departamentoPorId`). Quando não há equivalente conhecida, devolve "—".
 */
function departamentoDe(
  d: Disciplina,
  anoPpc: number | undefined,
  departamentoPorId: Record<string, string>,
): string {
  if (anoPpc !== 2010) return d.unidadeAcademica;
  return departamentoPorId[d.id] ?? "—";
}

/**
 * Renderiza um requisito, esmaecendo quando vazio ou "não há" e transformando
 * os nomes de disciplinas reconhecidos em gatilhos da caixa de informações.
 */
function Requisito({
  valor,
  candidatas,
}: {
  valor: string;
  candidatas: Candidata[];
}) {
  const vazio = !valor.trim() || normalizar(valor).trim() === "nao ha";
  if (vazio) return <span className="text-ufsj-gray/40">não há</span>;
  // Candidatas do PPC exibido, não as do provider (que traz uma por nome).
  return <TextoComDisciplinas texto={valor} candidatas={candidatas} />;
}

export function DisciplinasLista({
  ppcs,
  ppcAtivoId,
  disciplinas,
  visao = "lista",
  visaoPadrao = "lista",
  rota = "/disciplinas",
  somenteLeitura = false,
  apagarSoOptativas = false,
  seletorCurso,
  tituloCard,
  cursoSigla,
  cursoNome,
  equivalentesPorId,
  departamentoPorId,
  gruposEquivalencia,
  disciplinasEquivAntigo,
  disciplinasEquivNovo,
  anoAntigo,
  anoNovo,
}: {
  ppcs: Ppc[];
  ppcAtivoId: string | null;
  disciplinas: Disciplina[];
  visao?: Visao;
  /** Visão aberta sem `?visao=`; só as demais vão na URL. */
  visaoPadrao?: Visao;
  /** Caminho da página, base dos links de PPC/visão ("/" no portal público). */
  rota?: string;
  /** Portal público: sem chips/edição e detalhes sobrepostos (sem login). */
  somenteLeitura?: boolean;
  /** "Apagar" vale só para optativas (SIGRA e coordenação); o admin apaga todas. */
  apagarSoOptativas?: boolean;
  /** Seletor de curso, exibido na 1ª linha do layout público (antes dos chips de PPC). */
  seletorCurso?: ReactNode;
  /** Título do card público; divide a 1ª linha com a busca (à direita). */
  tituloCard?: ReactNode;
  /** Sigla do curso ativo, usada para a cor das disciplinas no mapa. */
  cursoSigla: string;
  /** Nome abreviado do curso, no título da tabela da visão Lista. */
  cursoNome: string;
  /** id da disciplina → equivalentes no outro currículo (para a caixa de infos). */
  equivalentesPorId: Record<string, ItemEquivalencia[]>;
  /** id da disciplina de 2010 → departamento inferido da equivalente de 2023. */
  departamentoPorId: Record<string, string>;
  /** Linhas derivadas da Tabela 2, para a visão de equivalências. */
  gruposEquivalencia: LinhaEquivalencia[];
  /** Disciplinas completas de cada PPC, para a caixa de infos das equivalências. */
  disciplinasEquivAntigo: DisciplinaInfo[];
  disciplinasEquivNovo: DisciplinaInfo[];
  /** Anos do PPC mais antigo e do mais novo do curso (null: só há um PPC). */
  anoAntigo: number | null;
  anoNovo: number | null;
}) {
  const [busca, setBusca] = useBuscaUrl();
  // Curso selecionado no seletor (?curso=<sigla>), preservado nos links de PPC
  // e visão para não cair no curso padrão ao trocar de PPC/visão.
  const cursoParam = useSearchParams().get("curso");
  const router = useRouter();
  const modo = useModoDisciplinas();
  // Os chips de conferência (revisada/conferir) só aparecem com "Revisar" ativo
  // (useModoDisciplinas já devolve null fora do modo edição).
  const mostrarChips = modo === "revisar" && !somenteLeitura;
  const editando = modo === "editar" && !somenteLeitura;
  const revisando = modo === "revisar" && !somenteLeitura;
  const apagando = modo === "apagar" && !somenteLeitura;
  const modoMapa = somenteLeitura ? null : modo;
  const [paraApagar, setParaApagar] = useState<Disciplina | null>(null);
  const [erroExclusao, setErroExclusao] = useState<string | null>(null);
  const [apagandoAgora, iniciarExclusao] = useTransition();
  // Sair do modo "Apagar" fecha o modal pendente.
  const alvoModal = apagando ? paraApagar : null;

  /** Em Editar/Apagar, o clique na linha vale por inteiro (inclusive nos
   * gatilhos e links internos, que ficam sem efeito). */
  function aoClicarLinha(e: React.MouseEvent, d: Disciplina) {
    if (!editando && !revisando && !apagando) return;
    e.preventDefault();
    e.stopPropagation();
    if (editando) router.push(`/disciplinas/${d.id}/editar`);
    else if (revisando) router.push(`/disciplinas/${d.id}/conferir`);
    else {
      if (apagarSoOptativas && !ehDisciplinaOptativa(d.periodo)) return;
      setErroExclusao(null);
      setParaApagar(d);
    }
  }

  // Filtro de períodos da visão Lista (null = todos; não persistido).
  const [periodosSel, setPeriodosSel] = useState<string[] | null>(null);
  const periodosDisponiveis = useMemo(
    () =>
      [...new Set(disciplinas.map((d) => grupoDoPeriodo(d.periodo)))].sort(
        (a, b) => ordemPeriodo(a) - ordemPeriodo(b) || a.localeCompare(b),
      ),
    [disciplinas],
  );

  const filtradas = useMemo(() => {
    const termo = normalizar(busca.trim());
    return disciplinas.filter(
      (d) =>
        (periodosSel === null || periodosSel.includes(grupoDoPeriodo(d.periodo))) &&
        (!termo || normalizar(d.componenteCurricular).includes(termo)),
    );
  }, [busca, disciplinas, periodosSel]);

  const porPeriodo = useMemo(() => {
    const mapa = new Map<string, Disciplina[]>();
    for (const d of filtradas) {
      const chave = grupoDoPeriodo(d.periodo);
      const grupo = mapa.get(chave) ?? [];
      grupo.push(d);
      mapa.set(chave, grupo);
    }
    return mapa;
  }, [filtradas]);

  const periodos = useMemo(
    () =>
      [...porPeriodo.keys()].sort((a, b) => ordemPeriodo(a) - ordemPeriodo(b)),
    [porPeriodo],
  );

  // Candidatas a serem citadas nos requisitos: todas as disciplinas do PPC.
  const candidatas = useMemo(() => candidatasDe(disciplinas), [disciplinas]);

  const revisadas = disciplinas.filter((d) => d.revisado).length;

  const anoAtivo = ppcs.find((p) => p.id === ppcAtivoId)?.ano;

  /** Monta a URL preservando os demais parâmetros da página. */
  const url = (mudancas: { ppc?: number; visao?: Visao }) => {
    const q = new URLSearchParams();
    if (cursoParam) q.set("curso", cursoParam);
    const ppc = mudancas.ppc ?? anoAtivo;
    if (ppc !== undefined) q.set("ppc", String(ppc));
    const visaoAlvo = mudancas.visao ?? visao;
    if (visaoAlvo !== visaoPadrao) q.set("visao", visaoAlvo);
    const qs = q.toString();
    return qs ? `${rota}?${qs}` : rota;
  };

  // URL desta visualização, para a página de detalhes voltar ao mesmo estado.
  const voltarUrl = url({});

  // Conjunto do PPC ativo (Lista e Mapa) e conjuntos dos dois PPCs
  // (Equivalências), para a caixa de informações rápidas.
  const conjuntoAtivo: ConjuntoDisciplinas = {
    disciplinas,
    anoPpc: anoAtivo,
  };
  const conjuntosEquiv: ConjuntoDisciplinas[] = [
    { disciplinas: disciplinasEquivAntigo, anoPpc: anoAntigo ?? undefined },
    { disciplinas: disciplinasEquivNovo, anoPpc: anoNovo ?? undefined },
  ];

  const classeChip = (ativo: boolean) =>
    `rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${
      ativo
        ? "border-ufsj-gray bg-ufsj-gray font-bold text-surface"
        : "border-ufsj-gray/40 text-ufsj-gray hover:border-ufsj-gray hover:text-ink"
    }`;
  const chipsPpc = ppcs.map((p) => (
    <Link
      key={p.id}
      href={url({ ppc: p.ano })}
      className={classeChip(ppcAtivoId === p.id)}
    >
      PPC {p.ano}
    </Link>
  ));
  const chipsVisao = (
    [
      ["mapa", "Mapa"],
      ["lista", "Lista"],
      ["equivalencias", "Equivalências"],
    ] as const
  ).map(([valor, rotulo]) => (
    <Link
      key={valor}
      href={url({ visao: valor })}
      aria-pressed={visao === valor}
      className={classeChip(visao === valor)}
    >
      {rotulo}
    </Link>
  ));

  const linhaBusca = (
    <div className="flex items-center justify-between gap-3">
      {tituloCard}
      {visao === "mapa" && (
        <div className="ml-auto">
          <BuscaExpansivel
            valor={busca}
            onChange={setBusca}
            rotulo="Buscar disciplina"
            placeholder="Buscar disciplina pelo nome…"
          />
        </div>
      )}
    </div>
  );

  const linhaControles = (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 max-sm:justify-center">
      {seletorCurso}
      {ppcs.length > 0 && (
        <>
          {seletorCurso && visao !== "equivalencias" && (
            <span
              aria-hidden
              className="hidden h-6 border-l border-ufsj-gray/30 sm:block"
            />
          )}
          {/* Em Equivalências a tabela já cruza os dois PPCs: sem seletor. */}
          {visao !== "equivalencias" && (
            <nav aria-label="PPC" className="flex flex-wrap items-center gap-2 max-sm:w-full max-sm:justify-center">
              {chipsPpc}
            </nav>
          )}
          <nav
            aria-label="Visão"
            className="ml-auto flex flex-wrap items-center gap-2 max-sm:ml-0 max-sm:w-full max-sm:justify-center"
          >
            {/* Lupa na linha dos chips, à esquerda de "Lista"; ao expandir
                cresce para a esquerda, sem empurrar os chips. */}
            {!somenteLeitura && visao === "mapa" && (
              <div className="relative size-9">
                <div className="absolute right-0 top-1/2 z-10 -translate-y-1/2 rounded-md">
                  <BuscaExpansivel
                    valor={busca}
                    onChange={setBusca}
                    rotulo="Buscar disciplina"
                    placeholder="Buscar disciplina pelo nome…"
                  />
                </div>
              </div>
            )}
            {!somenteLeitura && visao === "mapa" && (
              <span
                aria-hidden
                className="hidden h-6 border-l border-ufsj-gray/30 sm:block"
              />
            )}
            {chipsVisao}
          </nav>
        </>
      )}
      {ppcs.length === 0 && (
        <p className="text-ufsj-gray">
          Nenhum PPC importado. Rode{" "}
          <code className="rounded bg-ufsj-gray/10 px-1">
            npm run import:ppc -- ../data/ppc-2023.json
          </code>
          .
        </p>
      )}
    </div>
  );

  return (
    <>
      {/* Portal público: busca em cima; área logada: controles em cima. */}
      {somenteLeitura ? (
        <>
          {linhaBusca}
          {linhaControles}
        </>
      ) : (
        linhaControles
      )}

      {mostrarChips && ppcAtivoId !== null && (
        <p className="text-sm text-ufsj-gray">
          {disciplinas.length} disciplinas · {revisadas} revisadas ·{" "}
          {disciplinas.length - revisadas} pendentes de conferência
        </p>
      )}

      {visao === "mapa" && (
        <QuickInfoProvider
          conjuntos={[conjuntoAtivo]}
          equivalentesPorId={equivalentesPorId}
          voltarUrl={voltarUrl}
          cursoSigla={cursoSigla}
          detalheSobreposto={somenteLeitura}
        >
          <div
            className={
              somenteLeitura
                ? undefined
                : "relative left-1/2 w-screen -translate-x-1/2 px-6"
            }
          >
            <DisciplinasMapa
              disciplinas={disciplinas}
              filtro={busca}
              cursoSigla={cursoSigla}
              modo={modoMapa}
              aoClicarCard={(e, id) => {
                const d = disciplinas.find((x) => x.id === id);
                if (d) aoClicarLinha(e, d);
              }}
            />
            <LegendaMapa className="ml-auto mt-4 w-fit max-sm:mx-auto" />
          </div>
        </QuickInfoProvider>
      )}

      {visao === "equivalencias" && (
        <QuickInfoProvider
          conjuntos={conjuntosEquiv}
          equivalentesPorId={equivalentesPorId}
          voltarUrl={voltarUrl}
          detalheSobreposto={somenteLeitura}
        >
          <DisciplinasEquivalencias
            grupos={gruposEquivalencia}
            opcoesAntigo={disciplinasEquivAntigo.map((d) => ({
              id: d.id,
              nome: d.componenteCurricular,
            }))}
            opcoesNovo={disciplinasEquivNovo.map((d) => ({
              id: d.id,
              nome: d.componenteCurricular,
            }))}
            equivalentesPorId={equivalentesPorId}
            filtro={busca}
            onFiltro={setBusca}
            cursoNome={cursoNome}
            somenteLeitura={somenteLeitura}
            anoAntigo={anoAntigo}
            anoNovo={anoNovo}
          />
        </QuickInfoProvider>
      )}

      {visao === "lista" && (
        <QuickInfoProvider
          conjuntos={[conjuntoAtivo]}
          equivalentesPorId={equivalentesPorId}
          voltarUrl={voltarUrl}
          detalheSobreposto={somenteLeitura}
        >
          {busca.trim() && filtradas.length === 0 && (
            <p className="text-sm text-ufsj-gray">
              Nenhuma disciplina encontrada para “{busca.trim()}”.
            </p>
          )}

          <div className="overflow-x-auto rounded-lg border border-ufsj-gray/30 bg-card shadow-sm">
            <table className="tabela-cards w-full table-fixed text-sm">
              <colgroup>
                <col className="w-[26%]" />
                <col className="w-[6%]" />
                <col className="w-[10%]" />
                <col className="w-[23%]" />
                <col className="w-[23%]" />
                {mostrarChips && <col className="w-[12%]" />}
              </colgroup>
              <thead>
                <FiltrosToggle
                  tituloDestacado
                  titulo={`Disciplinas · ${cursoNome}${anoAtivo ? ` · PPC ${anoAtivo}` : ""}`}
                  colSpan={mostrarChips ? 6 : 5}
                  ativo={periodosSel !== null}
                  aoFecharFiltros={() => setPeriodosSel(null)}
                  buscaTitulo={
                    <BuscaExpansivel
                      valor={busca}
                      onChange={setBusca}
                      rotulo="Buscar disciplina"
                      placeholder="Buscar disciplina pelo nome…"
                      larguraAberta="w-[min(18rem,calc(100vw-4rem))]"
                    />
                  }
                >
                  <div className="space-y-1.5 text-center">
                    <span className="block text-xs font-medium uppercase tracking-wide text-ufsj-gray">
                      Filtros - Período
                    </span>
                    <div className="flex flex-col items-center gap-2">
                      <div className="flex flex-wrap items-center justify-center gap-1.5">
                        <ChipCoringa
                          ativo={periodosSel === null}
                          onClick={() => setPeriodosSel(null)}
                        >
                          Todos
                        </ChipCoringa>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        {periodosDisponiveis.map((p) => (
                          <Chip
                            key={p}
                            ativo={periodosSel?.[0] === p}
                            onClick={() =>
                              setPeriodosSel(periodosSel?.[0] === p ? null : [p])
                            }
                          >
                            {/^\d/.test(p) ? `${p} período` : "Optativas"}
                          </Chip>
                        ))}
                      </div>
                    </div>
                  </div>
                </FiltrosToggle>
                <tr className="col-desktop border-b border-ufsj-gray/20 text-left text-xs uppercase tracking-wide text-ufsj-gray">
                  <th className="px-4 py-3 font-semibold">Nome da Disciplina</th>
                  <th className="px-4 py-3 font-semibold">CH</th>
                  <th className="px-4 py-3 font-semibold">Dep.</th>
                  <th className="px-4 py-3 font-semibold">Pré-requisito</th>
                  <th className="px-4 py-3 font-semibold">Correquisito</th>
                  {mostrarChips && <th className="px-4 py-3 font-semibold" />}
                </tr>
              </thead>
              {periodos.map((periodo) => (
                <tbody key={periodo} className="divide-y divide-ufsj-gray/15">
                  <tr>
                    <td
                      colSpan={mostrarChips ? 6 : 5}
                      className="bg-titulo-tabela px-4 py-1 text-center text-sm font-bold"
                    >
                      {/^\d/.test(periodo) ? `${periodo} período` : "Optativas"}
                    </td>
                  </tr>
                  {porPeriodo.get(periodo)!.map((d) => (
                      <LinhaDisciplina
                        key={d.id}
                        id={d.id}
                        onClickCapture={(e) => aoClicarLinha(e, d)}
                        className={`align-top ${
                          editando
                            ? "hover:!bg-yellow-300/40"
                            : revisando
                              ? "hover:!bg-blue-400/25"
                              : apagando
                                ? "hover:!bg-ufsj-red/15"
                                : "hover:!bg-titulo-tabela focus-visible:!bg-titulo-tabela"
                        }`}
                      >
                        <td className="px-4 py-3 font-medium">
                          {d.componenteCurricular}
                        </td>
                        <td data-label="CH" className="px-4 py-3 whitespace-nowrap text-ufsj-gray">
                          {d.chTotal}
                        </td>
                        <td data-label="Dep." className="px-4 py-3 text-ufsj-gray">
                          {departamentoDe(d, anoAtivo, departamentoPorId)}
                        </td>
                        <td data-label="Pré-requisito" className="px-4 py-3">
                          <Requisito
                            valor={d.preRequisito}
                            candidatas={candidatas}
                          />
                        </td>
                        <td data-label="Correquisito" className="px-4 py-3">
                          <Requisito
                            valor={d.correquisito}
                            candidatas={candidatas}
                          />
                        </td>
                        {mostrarChips && (
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1">
                              <span
                                className={`inline-block shrink-0 rounded-full px-3 py-0.5 text-xs font-medium whitespace-nowrap ${
                                  d.revisado
                                    ? "bg-green-100 text-green-800"
                                    : "bg-amber-100 text-amber-800"
                                }`}
                              >
                                {d.revisado ? "revisada ✓" : "conferir"}
                              </span>
                            </div>
                          </td>
                        )}
                      </LinhaDisciplina>
                  ))}
                </tbody>
              ))}
            </table>
          </div>
        </QuickInfoProvider>
      )}

      {alvoModal && (
        <ModalConfirmacao
          titulo={`Deseja mesmo deletar a disciplina ${alvoModal.componenteCurricular}?`}
          rotuloConfirmar={apagandoAgora ? "Deletando…" : "Deletar"}
          onCancelar={() => setParaApagar(null)}
          onConfirmar={() => {
            if (apagandoAgora) return;
            iniciarExclusao(async () => {
              const r = await excluirDisciplina(
                alvoModal.id,
                undefined,
                new FormData(),
              );
              if (r?.error) setErroExclusao(r.error);
              else setParaApagar(null);
            });
          }}
        >
          Esta ação não pode ser desfeita.
          {erroExclusao && (
            <span className="mt-2 block text-accent">{erroExclusao}</span>
          )}
        </ModalConfirmacao>
      )}
    </>
  );
}
