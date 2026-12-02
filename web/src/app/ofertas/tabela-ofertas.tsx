"use client";

import { useMemo, useState, type ReactNode } from "react";
import { BuscaExpansivel } from "@/components/busca-expansivel";
import { umDentre, useEstadoPersistido } from "@/components/estado-persistido";
import { BotaoOrdenacao, DIRECOES, type Dir } from "@/components/ordenacao";
import { removerAtribuicao } from "./actions";
import { AtribuirProfessor } from "./atribuir-professor";
import { useAtribuirProfessores } from "./ofertas-acoes";

export type LinhaOferta = {
  disciplinaId: string;
  componenteCurricular: string;
  periodo: string;
  curriculo: string;
  ofertaId: string | null;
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

const classeChip = (ativo: boolean) =>
  `rounded-full border px-4 py-1.5 text-sm font-medium ${
    ativo
      ? "border-ufsj-red bg-ufsj-red text-ufsj-white"
      : "border-ufsj-gray/40 text-ufsj-gray hover:border-ufsj-red hover:text-accent"
  }`;

export function TabelaOfertas({
  linhas,
  professores,
  podeEditar,
  seletorCurso,
  semestreId,
}: {
  linhas: LinhaOferta[];
  professores: ProfessorOpcao[];
  podeEditar: boolean;
  /** Seletores de curso e semestre, renderizados na mesma linha dos chips de PPC. */
  seletorCurso?: ReactNode;
  /** Semestre exibido: as atribuições feitas na tela valem para ele. */
  semestreId: string;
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
  const [busca, setBusca] = useState("");
  // PPC exibido: por padrão o mais recente (escolha só vale enquanto existir).
  const ppcs = useMemo(
    () => [...new Set(linhas.map((l) => l.curriculo))].sort(),
    [linhas],
  );
  const [ppcEscolhido, setPpcEscolhido] = useState<string | null>(null);
  const ppcAtivo =
    ppcEscolhido && ppcs.includes(ppcEscolhido)
      ? ppcEscolhido
      : (ppcs.at(-1) ?? null);

  const filtradas = useMemo(() => {
    const termo = normalizar(busca.trim());
    const doPpc = linhas.filter((l) => l.curriculo === ppcAtivo);
    if (!termo) return doPpc;
    return doPpc.filter((l) =>
      normalizar(
        `${l.componenteCurricular} ${l.docentes.map((d) => d.nome).join(" ")}`,
      ).includes(termo),
    );
  }, [linhas, busca, ppcAtivo]);

  const porNome = (a: LinhaOferta, b: LinhaOferta) =>
    a.componenteCurricular.localeCompare(b.componenteCurricular, "pt-BR");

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
        return sinal * porNome(a, b);
      }
      // Desempate sempre alfabético (A→Z).
      return porNome(a, b);
    });
  }, [filtradas, campo, dir]);

  const colunas = 5; // PPC, Período, Disciplina, Professores, lupa

  function renderTabela(itens: LinhaOferta[]) {
    let faixa = 0;
    return (
      // Na atribuição, o overflow é liberado para a lista de professores não
      // ser cortada.
      <div
        className={`${atribuindo ? "" : "overflow-x-auto"} rounded-lg border border-ufsj-gray/30 bg-card shadow-sm`}
      >
        {/* Larguras fixas: com layout automático, as colunas mudavam de
            largura conforme o conteúdo do PPC exibido. */}
        <table className="w-full table-fixed text-sm">
          <colgroup>
            <col className="w-[9%]" />
            <col className="w-[11%]" />
            <col className="w-[38%]" />
            <col className="w-[34%]" />
            <col className="w-[8%]" />
          </colgroup>
          <thead>
            <tr className="border-b border-ufsj-gray/20 text-left text-xs uppercase tracking-wide text-ufsj-gray">
              <th className="px-4 py-3 font-semibold">PPC</th>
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
              <th className="px-4 py-3 font-semibold">
                <BotaoOrdenacao
                  ativo={campo === "professores"}
                  dir={dir}
                  onClick={() => ordenarPor("professores")}
                >
                  Professores
                </BotaoOrdenacao>
              </th>
              {/* Lupa à direita; ao expandir cresce para a esquerda, por cima
                  do cabeçalho, sem alterar a largura das colunas. */}
              <th className="relative px-2">
                <div className="absolute right-2 top-1/2 z-10 -translate-y-1/2 rounded-md bg-card">
                  <BuscaExpansivel
                    valor={busca}
                    onChange={setBusca}
                    rotulo="Buscar oferta"
                    placeholder="Buscar por disciplina ou professor…"
                    larguraAberta="w-96"
                  />
                </div>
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
                  key={l.disciplinaId}
                  className={`align-top ${
                    campo === "periodo" && faixa % 2 === 1
                      ? "bg-ufsj-gray/10"
                      : ""
                  }`}
                >
                  <td className="whitespace-nowrap px-4 py-3 text-ufsj-gray">
                    {l.curriculo}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-ufsj-gray">
                    {l.periodo}
                  </td>
                  <td className="px-4 py-3 font-medium">
                    {l.componenteCurricular}
                  </td>
                  {/* Ocupa também a coluna da lupa, para ter mais espaço. */}
                  <td colSpan={2} className="px-4 py-3">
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
                              className="inline-flex items-center gap-1.5 rounded-full bg-ufsj-red/10 px-3 py-1 text-xs font-medium text-accent hover:bg-ufsj-red/20"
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
                            className="rounded-full bg-ufsj-red/10 px-3 py-1 text-xs font-medium text-accent"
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
                          professores={professores}
                          jaAtribuidos={l.docentes.map((d) => d.professorId)}
                        />
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {itens.length === 0 && (
              <tr>
                <td
                  colSpan={colunas}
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
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        {seletorCurso}
        {ppcs.length > 0 && (
          <>
            {seletorCurso && (
              <span
                aria-hidden
                className="hidden h-6 border-l border-ufsj-gray/30 sm:block"
              />
            )}
            <nav aria-label="PPC" className="flex flex-wrap items-center gap-2">
              {ppcs.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPpcEscolhido(p)}
                  aria-pressed={ppcAtivo === p}
                  className={classeChip(ppcAtivo === p)}
                >
                  PPC {p}
                </button>
              ))}
            </nav>
          </>
        )}
      </div>

      {renderTabela(ordenadas)}
    </>
  );
}
