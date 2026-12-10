"use client";

import { useMemo, useState, useTransition, type ReactNode } from "react";
import { useBuscaUrl } from "@/components/use-busca-url";
import { BuscaExpansivel } from "@/components/busca-expansivel";
import { umDentre, useEstadoPersistido } from "@/components/estado-persistido";
import { BotaoOrdenacao, DIRECOES, type Dir } from "@/components/ordenacao";
import { novaOferta, removerAtribuicao } from "./actions";
import { AtribuirProfessor } from "./atribuir-professor";
import {
  useAlterarOferta,
  useAtribuirProfessores,
  useNovaOferta,
} from "./ofertas-acoes";
import { ChipOferta } from "./chip-oferta";
import {
  GatilhoDisciplina,
  QuickInfoProvider,
  type ConjuntoDisciplinas,
} from "../disciplinas/disciplinas-quick-info";
import type { ItemEquivalencia } from "../disciplinas/equivalencias";

export type LinhaOferta = {
  disciplinaId: string;
  componenteCurricular: string;
  /**
   * " - Turma A", " - Turma B"… quando a disciplina tem mais de uma oferta no
   * semestre; "" caso contrário. Uma linha por oferta.
   */
  turma: string;
  periodo: string;
  curriculo: string;
  ofertaId: string | null;
  /** Existe oferta desta disciplina no semestre exibido. */
  ofertada: boolean;
  docentes: { professorId: string; nome: string }[];
};

type ProfessorOpcao = { id: string; nome: string };

const CAMPOS = ["disciplina", "periodo", "professores"] as const;
type Campo = (typeof CAMPOS)[number];

/** Minúsculas e sem acentos, para a busca ignorar caixa e diacríticos. */
function normalizar(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Ordena "1º" < "2º" < ... < "10º"; períodos não numéricos (optativas) vão para o fim. */
function ordemPeriodo(p: string): number {
  const n = parseInt(p, 10);
  return Number.isNaN(n) ? 999 : n;
}

export function TabelaOfertas({
  linhas,
  professores,
  podeEditar,
  seletorCurso,
  semestreId,
  semestreRotulo,
  conjuntosInfo,
  equivalentesPorId,
}: {
  /** Disciplinas de cada PPC do curso, para a caixa de informações rápidas. */
  conjuntosInfo: ConjuntoDisciplinas[];
  equivalentesPorId: Record<string, ItemEquivalencia[]>;
  linhas: LinhaOferta[];
  professores: ProfessorOpcao[];
  podeEditar: boolean;
  /** Seletores de curso e semestre. */
  seletorCurso?: ReactNode;
  /** Semestre exibido: as atribuições feitas na tela valem para ele. */
  semestreId: string;
  /** Semestre exibido, "2027/1", para o cabeçalho da coluna de oferta. */
  semestreRotulo: string;
}) {
  // Ordenação guardada por página (ver estado-persistido).
  const [campo, setCampo] = useEstadoPersistido<Campo>(
    "fac:ofertas:lista:campo",
    "disciplina",
    umDentre(CAMPOS),
  );
  const [dir, setDir] = useEstadoPersistido<Dir>(
    "fac:ofertas:lista:dir",
    "asc",
    umDentre(DIRECOES),
  );

  // Clicar num campo já ativo inverte o sentido; num novo campo, começa ascendente.
  function ordenarPor(c: Campo) {
    if (c === campo) {
      setDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setCampo(c);
      setDir("asc");
    }
  }
  const atribuindo = useAtribuirProfessores();
  const alterando = useAlterarOferta();
  const criando = useNovaOferta() && podeEditar;
  const [criandoPendente, iniciarCriacao] = useTransition();
  const [erroCriacao, setErroCriacao] = useState<string | null>(null);
  // Oferta recém-criada: a linha dela pisca em verde por 2s (ver globals.css).
  const [destaqueId, setDestaqueId] = useState<string | null>(null);
  const [busca, setBusca] = useBuscaUrl();

  // Modo "Nova turma de disciplina": clicar na linha de uma disciplina cria outra oferta dela.
  function criarOferta(l: LinhaOferta) {
    if (criandoPendente) return;
    setErroCriacao(null);
    iniciarCriacao(async () => {
      const r = await novaOferta(l.disciplinaId, semestreId);
      if (r.error) {
        setErroCriacao(r.error);
        return;
      }
      if (r.ofertaId) {
        setDestaqueId(r.ofertaId);
        // Depois da animação, tira a classe (permite destacar de novo).
        setTimeout(() => setDestaqueId(null), 2000);
      }
    });
  }
  // As linhas já vêm do servidor conforme a grade "PPC por período" do semestre.
  // As não ofertadas aparecem sempre (a coluna de oferta as distingue).
  const filtradas = useMemo(() => {
    const termo = normalizar(busca.trim());
    if (!termo) return linhas;
    return linhas.filter((l) =>
      normalizar(
        `${l.componenteCurricular}${l.turma} ${l.docentes.map((d) => d.nome).join(" ")}`,
      ).includes(termo),
    );
  }, [linhas, busca]);

  // Turmas da mesma disciplina ficam juntas e em ordem (A, B…).
  const porNome = (a: LinhaOferta, b: LinhaOferta) =>
    a.componenteCurricular.localeCompare(b.componenteCurricular, "pt-BR") ||
    a.turma.localeCompare(b.turma, "pt-BR");

  const ordenadas = useMemo(() => {
    const sinal = dir === "asc" ? 1 : -1;
    // Professores: pelo primeiro nome da lista; disciplinas sem docente vão
    // sempre para o fim, em qualquer sentido.
    const primeiroDocente = (l: LinhaOferta) =>
      l.docentes
        .map((d) => d.nome)
        .sort((a, b) => a.localeCompare(b, "pt-BR"))[0] ?? null;
    return [...filtradas].sort((a, b) => {
      if (campo === "periodo") {
        const c = ordemPeriodo(a.periodo) - ordemPeriodo(b.periodo);
        if (c !== 0) return sinal * c;
      } else if (campo === "professores") {
        const pa = primeiroDocente(a);
        const pb = primeiroDocente(b);
        if (pa === null && pb !== null) return 1;
        if (pa !== null && pb === null) return -1;
        if (pa !== null && pb !== null) {
          const c = pa.localeCompare(pb, "pt-BR");
          if (c !== 0) return sinal * c;
        }
      } else {
        const c = a.componenteCurricular.localeCompare(
          b.componenteCurricular,
          "pt-BR",
        );
        // Descendente inverte as disciplinas, mas mantém as turmas em A, B…
        return c !== 0 ? sinal * c : a.turma.localeCompare(b.turma, "pt-BR");
      }
      // Desempate sempre alfabético (A→Z).
      return porNome(a, b);
    });
  }, [filtradas, campo, dir]);

  const colunas = 5; // PPC, Período, Disciplina, Professores (2 colunas da grade)

  function renderTabela(itens: LinhaOferta[]) {
    let faixa = 0;
    return (
      // Na atribuição, o overflow é liberado para a lista de professores não
      // ser cortada.
      <div
        className={`${atribuindo ? "" : "overflow-x-auto"} rounded-lg border border-ufsj-gray/30 bg-card shadow-sm`}
      >
        {/* Larguras fixas, para as colunas não mudarem com o conteúdo. */}
        <table className="tabela-cards w-full table-fixed text-sm">
          <colgroup>
            <col className="w-[9%]" />
            <col className="w-[11%]" />
            <col className="w-[30%]" />
            <col className="w-[26%]" />
            <col className="w-[8%]" />
            <col className="w-[16%]" />
          </colgroup>
          <thead>
            <tr className="border-b border-ufsj-gray/20 text-left text-xs uppercase tracking-wide text-ufsj-gray">
              <th className="px-4 py-3 font-semibold col-desktop">PPC</th>
              <th className="px-4 py-3 font-semibold">
                <BotaoOrdenacao
                  ativo={campo === "periodo"}
                  dir={dir}
                  onClick={() => ordenarPor("periodo")}
                >
                  Período
                </BotaoOrdenacao>
              </th>
              <th className="px-4 py-3 font-semibold">
                <BotaoOrdenacao
                  ativo={campo === "disciplina"}
                  dir={dir}
                  onClick={() => ordenarPor("disciplina")}
                >
                  Disciplina
                </BotaoOrdenacao>
              </th>
              {/* Ocupa também a coluna que era da lupa, como as células. */}
              <th colSpan={2} className="px-4 py-3 font-semibold">
                <BotaoOrdenacao
                  ativo={campo === "professores"}
                  dir={dir}
                  onClick={() => ordenarPor("professores")}
                >
                  Professores
                </BotaoOrdenacao>
              </th>
              <th className="px-4 py-3 text-center font-semibold normal-case tracking-normal">
                Ofertada em {semestreRotulo}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ufsj-gray/15">
            {itens.map((l, i) => {
              // Ordenada por período, os blocos de períodos consecutivos
              // alternam entre dois tons de cinza próximos.
              if (i > 0 && l.periodo !== itens[i - 1].periodo) faixa += 1;
              return (
                <tr
                  key={l.ofertaId ?? l.disciplinaId}
                  // Garante que a nova turma apareça na tela, se estiver fora.
                  ref={
                    l.ofertaId !== null && l.ofertaId === destaqueId
                      ? (el) =>
                          el?.scrollIntoView({
                            block: "nearest",
                            behavior: "smooth",
                          })
                      : undefined
                  }
                  // "Nova turma de disciplina": a linha inteira é o alvo do clique.
                  onClick={criando ? () => criarOferta(l) : undefined}
                  title={
                    criando ? "Clique para criar uma nova oferta" : undefined
                  }
                  // Não ofertada: textos esmaecidos, menos a coluna do chip.
                  className={`align-top ${
                    l.ofertaId !== null && l.ofertaId === destaqueId
                      ? "destaque-linha-nova"
                      : ""
                  } ${
                    criando
                      ? `cursor-pointer hover:bg-ufsj-red/10 ${criandoPendente ? "pointer-events-none opacity-60" : ""}`
                      : ""
                  } ${
                    campo === "periodo" && faixa % 2 === 1
                      ? "bg-ufsj-gray/10"
                      : ""
                  } ${
                    l.ofertada
                      ? ""
                      : podeEditar && atribuindo
                        ? "[&>td:not(:last-child):not([data-label=Professores])]:opacity-50"
                        : "[&>td:not(:last-child)]:opacity-50"
                  }`}
                >
                  <td data-label="PPC" className="inline-mobile whitespace-nowrap px-4 py-3 font-medium text-ink">
                    {l.curriculo}
                  </td>
                  <td data-label="Período" className="inline-mobile whitespace-nowrap px-4 py-3 font-medium text-ink">
                    {l.periodo}
                  </td>
                  <td className="px-4 py-3 font-medium">
                    {criando ? (
                      // No modo "Nova turma de disciplina" o nome não abre a caixa de
                      // informações: o clique é para criar a oferta.
                      <span className="text-ink">
                        {l.componenteCurricular}
                        {l.turma}
                      </span>
                    ) : (
                      <GatilhoDisciplina
                        id={l.disciplinaId}
                        className="text-ink hover:!text-accent"
                      >
                        {l.componenteCurricular}
                        {l.turma}
                      </GatilhoDisciplina>
                    )}
                  </td>
                  {/* Ocupa também a coluna da lupa, para ter mais espaço. */}
                  <td colSpan={2} data-label="Professores" className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {l.docentes.map((doc) =>
                        podeEditar && atribuindo && l.ofertaId ? (
                          <form
                            key={doc.professorId}
                            action={removerAtribuicao.bind(
                              null,
                              l.ofertaId,
                              doc.professorId,
                            )}
                          >
                            <button
                              type="submit"
                              className="inline-flex items-center gap-1.5 rounded-full bg-ufsj-gray/15 px-3 py-1 font-medium text-ink transition-colors hover:bg-ufsj-red/10 hover:text-accent"
                              title="clique para remover"
                            >
                              {doc.nome}
                              <span
                                aria-hidden
                                className="text-base leading-none"
                              >
                                ×
                              </span>
                            </button>
                          </form>
                        ) : (
                          <span
                            key={doc.professorId}
                            className="rounded-full bg-ufsj-gray/15 px-3 py-1 font-medium text-ink"
                          >
                            {doc.nome}
                          </span>
                        ),
                      )}
                      {!(podeEditar && atribuindo) &&
                        l.docentes.length === 0 && (
                          <span className="text-ufsj-gray/70">—</span>
                        )}

                      {podeEditar && atribuindo && professores.length > 0 && (
                        <AtribuirProfessor
                          disciplinaId={l.disciplinaId}
                          semestreId={semestreId}
                          ofertaId={l.ofertaId}
                          professores={professores}
                          jaAtribuidos={l.docentes.map((d) => d.professorId)}
                        />
                      )}
                    </div>
                  </td>
                  <td
                    data-label={`Ofertada em ${semestreRotulo}`}
                    className="px-4 py-3 text-center"
                  >
                    <ChipOferta
                      disciplinaId={l.disciplinaId}
                      semestreId={semestreId}
                      ofertaId={l.ofertaId}
                      ofertada={l.ofertada}
                      editavel={podeEditar && alterando}
                    />
                  </td>
                </tr>
              );
            })}
            {itens.length === 0 && (
              <tr>
                <td
                  colSpan={colunas + 1}
                  className="px-4 py-6 text-center text-ufsj-gray"
                >
                  {busca.trim()
                    ? `Nenhuma oferta encontrada para “${busca.trim()}”.`
                    : "Nenhuma disciplina cadastrada."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <QuickInfoProvider
      conjuntos={conjuntosInfo}
      equivalentesPorId={equivalentesPorId}
      detalheSobreposto
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        {seletorCurso}
        {/* Lupa à direita da linha dos seletores; ao expandir cresce para a esquerda. */}
        <div className="ml-auto">
          <BuscaExpansivel
            valor={busca}
            onChange={setBusca}
            rotulo="Buscar oferta"
            placeholder="Buscar por disciplina ou professor…"
            larguraAberta="w-[min(24rem,calc(100vw-4rem))]"
          />
        </div>
      </div>

      {erroCriacao && (
        <p role="alert" className="text-sm text-accent">
          {erroCriacao}
        </p>
      )}

      {renderTabela(ordenadas)}
    </QuickInfoProvider>
  );
}
