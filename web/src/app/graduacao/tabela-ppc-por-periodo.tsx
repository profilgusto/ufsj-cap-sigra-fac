"use client";

import { useState, useTransition } from "react";
import { Botao } from "@/components/botao";
import { ModalConfirmacao } from "@/components/modal-confirmacao";
import { usePainelEdicao } from "@/components/painel-edicao";
import { SeletorSemestre, type SemestreSeletorOpcao } from "@/components/seletor-semestre";
import { salvarPpcPorPeriodo } from "./cursos-actions";

export type PpcPorPeriodoCurso = {
  id: string;
  nome: string;
  periodos: number;
  /** Semestre selecionado deste curso; null = o curso não tem esse semestre. */
  semestreId: string | null;
  /** PPC (ano) que rege cada período no semestre selecionado. */
  anos: number[];
  /** Semestre de que a grade foi herdada (ex.: "2026/1"), se não for própria. */
  origem: string | null;
  /** Anos dos PPCs cadastrados do curso. */
  ppcs: number[];
};

/** Trecho contíguo de períodos (1-based, inclusivos) regido pelo mesmo PPC. */
type Faixa = { ano: number; de: number; ate: number };

function faixasDe(anos: number[]): Faixa[] {
  const faixas: Faixa[] = [];
  for (let i = 0; i < anos.length; i++) {
    const ultima = faixas[faixas.length - 1];
    if (ultima && ultima.ano === anos[i]) ultima.ate = i + 1;
    else faixas.push({ ano: anos[i], de: i + 1, ate: i + 1 });
  }
  return faixas;
}

/** Cada PPC forma no máximo uma faixa (a vigência é um bloco por PPC). */
function contiguo(anos: number[]): boolean {
  const faixas = faixasDe(anos);
  return new Set(faixas.map((f) => f.ano)).size === faixas.length;
}

/**
 * PPCs do curso ainda sem nenhum período na linha, do mais recente ao mais
 * antigo — candidatos a "nascer" ao puxar a borda de um chip.
 */
function ppcsLivres(curso: PpcPorPeriodoCurso, anos: number[]): number[] {
  const usados = new Set(anos);
  return curso.ppcs
    .filter((a) => !usados.has(a))
    .sort((a, b) => b - a);
}

/**
 * Resultado de arrastar uma borda de chip `delta` períodos (positivo = para a
 * direita), a partir da linha `anos`. Qualquer chip arrasta de qualquer lado:
 * - borda direita: avança sobre o chip seguinte (ou recua devolvendo períodos);
 *   no último chip, recuar cria, ao final, uma faixa do PPC livre mais antigo;
 * - borda esquerda: avança/recua sobre o chip anterior; no primeiro chip,
 *   recuar (para a direita) cria, no início, uma faixa do PPC livre mais
 *   recente.
 * Cada PPC permanece num bloco contíguo; um chip pode encolher até sumir, e
 * mais de dois PPCs podem conviver. Devolve `anos` inalterado se não houver o
 * que fazer.
 */
function arrastarBorda(
  curso: PpcPorPeriodoCurso,
  anos: number[],
  indiceFaixa: number,
  lado: "esquerda" | "direita",
  delta: number,
): number[] {
  const faixas = faixasDe(anos);
  const faixa = faixas[indiceFaixa];
  const n = anos.length;
  const novo = [...anos];
  const livres = ppcsLivres(curso, anos);

  if (lado === "direita") {
    const fim = Math.max(faixa.de, Math.min(n, faixa.ate + delta));
    if (fim > faixa.ate) {
      // Avança: os períodos tomados passam ao PPC deste chip.
      for (let p = faixa.ate + 1; p <= fim; p++) novo[p - 1] = faixa.ano;
    } else if (fim < faixa.ate) {
      // Recua: os períodos liberados vão ao chip seguinte ou, no último chip, a
      // um PPC ainda sem período.
      const seguinte = faixas[indiceFaixa + 1]?.ano ?? livres.at(-1);
      if (seguinte === undefined) return anos;
      for (let p = fim + 1; p <= faixa.ate; p++) novo[p - 1] = seguinte;
    }
    return novo;
  }

  // Borda esquerda: ajusta o início do chip.
  const inicio = Math.max(1, Math.min(faixa.ate, faixa.de + delta));
  if (inicio < faixa.de) {
    // Avançou para a esquerda: toma períodos do chip anterior. No primeiro
    // chip não há anterior — nada a fazer.
    const anterior = faixas[indiceFaixa - 1]?.ano;
    if (anterior === undefined) return anos;
    for (let p = inicio; p < faixa.de; p++) novo[p - 1] = faixa.ano;
  } else if (inicio > faixa.de) {
    // Recuou pela esquerda: os períodos liberados vão ao chip anterior ou, no
    // primeiro chip, a um PPC livre (novo trecho no início).
    const anterior = faixas[indiceFaixa - 1]?.ano ?? livres[0];
    if (anterior === undefined) return anos;
    for (let p = faixa.de; p < inicio; p++) novo[p - 1] = anterior;
  }
  return novo;
}

/** Cores dos chips, por posição do PPC (do mais recente ao mais antigo). Sólidas: o fundo listrado da tabela não deve aparecer através delas. */
const CORES_CHIP = [
  "border-ufsj-red bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200",
  "border-ufsj-gray/60 bg-neutral-200 text-neutral-800 dark:bg-neutral-700 dark:text-neutral-100",
  "border-emerald-600 bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-100",
  "border-sky-600 bg-sky-100 text-sky-800 dark:bg-sky-900 dark:text-sky-100",
];

/**
 * Fundo listrado de uma célula que cobre os períodos `de`..`de + span - 1`:
 * os períodos pares levam um tom levemente mais claro, alinhado às colunas (que
 * têm larguras iguais — `table-fixed`). Vale também para células que se estendem
 * por vários períodos, onde um fundo de coluna não aparece.
 */
function fundoListrado(de: number, span: number): React.CSSProperties {
  const tom = "color-mix(in oklab, var(--color-ufsj-gray) 10%, transparent)";
  const paradas = Array.from({ length: span }, (_, k) => {
    const cor = (de + k) % 2 === 0 ? tom : "transparent";
    return `${cor} ${(k / span) * 100}% ${((k + 1) / span) * 100}%`;
  });
  return { backgroundImage: `linear-gradient(to right, ${paradas.join(", ")})` };
}

/** Símbolo de "puxador" (dois pontos verticais) nas bordas arrastáveis do chip. */
function Puxador() {
  return (
    <svg
      viewBox="0 0 8 14"
      className="h-4 w-2.5 opacity-80"
      fill="currentColor"
      aria-hidden
    >
      <circle cx="2" cy="3" r="1" />
      <circle cx="6" cy="3" r="1" />
      <circle cx="2" cy="7" r="1" />
      <circle cx="6" cy="7" r="1" />
      <circle cx="2" cy="11" r="1" />
      <circle cx="6" cy="11" r="1" />
    </svg>
  );
}

type SeletorSemestreProps = {
  semestres: SemestreSeletorOpcao[];
  valorAtivo: string;
  /** Rótulo do semestre exibido (ex.: "2026/2"), citado na confirmação. */
  rotulo: string;
};

export function TabelaPpcPorPeriodo({
  cursos,
  seletor,
}: {
  cursos: PpcPorPeriodoCurso[];
  /** Seletor do semestre letivo, na linha acima da tabela. */
  seletor: SeletorSemestreProps | null;
}) {
  // Edição (seletor e alças de arrasto) só com o modo edição do bloco ligado.
  const { editando } = usePainelEdicao();
  const [salvando, iniciar] = useTransition();
  // Grades alteradas e ainda NÃO salvas, por curso. Só vão ao servidor (e só
  // passam a valer nas ofertas) quando a pessoa confirma em "Salvar".
  const [local, setLocal] = useState<Record<string, number[]>>({});
  const [confirmando, setConfirmando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const maxPeriodos = cursos.reduce((m, c) => Math.max(m, c.periodos), 0);

  function anosDe(curso: PpcPorPeriodoCurso): number[] {
    return local[curso.id] ?? curso.anos;
  }

  const modificados = cursos.filter((c) => {
    const l = local[c.id];
    return l !== undefined && l.some((v, i) => v !== c.anos[i]);
  });

  /** Guarda a grade editada (ou descarta a edição do curso se voltou ao original). */
  function editar(curso: PpcPorPeriodoCurso, anos: number[]) {
    setLocal((l) => {
      const resto = { ...l };
      if (anos.every((v, i) => v === curso.anos[i])) delete resto[curso.id];
      else resto[curso.id] = anos;
      return resto;
    });
  }

  function descartar() {
    setLocal({});
    setAviso(null);
  }

  function salvarTudo() {
    iniciar(async () => {
      for (const c of modificados) {
        if (c.semestreId) await salvarPpcPorPeriodo(c.id, c.semestreId, anosDe(c));
      }
      setLocal({});
      setConfirmando(false);
    });
  }

  function trocarPpc(curso: PpcPorPeriodoCurso, faixa: Faixa, ano: number) {
    const novo = [...anosDe(curso)];
    for (let p = faixa.de; p <= faixa.ate; p++) novo[p - 1] = ano;
    if (!contiguo(novo)) {
      setAviso(
        `${curso.nome}: PPC${ano} já ocupa outros períodos — um PPC precisa ficar num bloco contínuo. Arraste a borda do chip para ajustar.`,
      );
      return;
    }
    setAviso(null);
    editar(curso, novo);
  }

  /**
   * Inicia o arrasto de uma borda. Os eventos de movimento/soltura ficam na
   * janela (e não no elemento): ao criar um trecho novo, o chip arrastado é
   * remontado e um pointer capture preso a ele se perderia.
   */
  function iniciarArrasto(
    e: React.PointerEvent<HTMLDivElement>,
    curso: PpcPorPeriodoCurso,
    indiceFaixa: number,
    lado: "esquerda" | "direita",
    periodosNaFaixa: number,
  ) {
    const celula = e.currentTarget.closest("td");
    if (!celula || salvando) return;
    e.preventDefault();
    const larguraPeriodo = celula.getBoundingClientRect().width / periodosNaFaixa;
    const inicioX = e.clientX;
    const base = anosDe(curso);
    setAviso(null);

    function mover(ev: PointerEvent) {
      const delta = Math.round((ev.clientX - inicioX) / larguraPeriodo);
      editar(curso, arrastarBorda(curso, base, indiceFaixa, lado, delta));
    }

    function soltar() {
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
      window.removeEventListener("pointercancel", soltar);
    }

    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
    window.addEventListener("pointercancel", soltar);
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {seletor ? (
          <SeletorSemestre
            parametro="semestre"
            rotulo="Semestre letivo"
            semestres={seletor.semestres}
            valorAtivo={seletor.valorAtivo}
            desabilitado={modificados.length > 0 || salvando}
            motivoDesabilitado="Salve ou descarte as alterações antes de trocar de semestre"
          />
        ) : (
          <span />
        )}
        {modificados.length > 0 && (
          <div className="flex items-center gap-2">
            <Botao tom="confirmar" tamanho="sm" onClick={() => setConfirmando(true)} disabled={salvando}>
              Salvar
            </Botao>
            <Botao tom="critico-hover" tamanho="sm" onClick={descartar} disabled={salvando}>
              Descartar
            </Botao>
          </div>
        )}
      </div>
      {aviso && <p className="text-sm text-accent">{aviso}</p>}
      <div className="overflow-x-auto rounded-lg border border-ufsj-gray/30 bg-card shadow-sm">
        <table className="w-full min-w-[56rem] table-fixed text-sm">
          {/* Larguras iguais para os períodos: o fundo listrado das células se
              alinha às colunas do cabeçalho. */}
          <colgroup>
            <col className="w-44" />
            {Array.from({ length: maxPeriodos }, (_, i) => (
              <col key={i} />
            ))}
          </colgroup>
          <thead>
            <tr className="border-b border-ufsj-gray/20 text-left text-xs text-ufsj-gray">
              <th className="sticky left-0 z-10 bg-card px-4 py-3 font-semibold">
                Curso
              </th>
              {Array.from({ length: maxPeriodos }, (_, i) => (
                <th
                  key={i}
                  className={`whitespace-nowrap px-1 py-3 text-center font-semibold ${
                    (i + 1) % 2 === 0 ? "bg-ufsj-gray/10" : ""
                  }`}
                >
                  {i + 1}º
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-ufsj-gray/15">
            {cursos.map((curso) => {
              const anos = anosDe(curso);
              const opcoes = [...curso.ppcs].sort((a, b) => b - a);
              const faixas = faixasDe(anos);
              const ocupado = salvando;
              return (
                <tr key={curso.id} className="align-middle">
                  <td className="sticky left-0 z-10 bg-card px-4 py-2 font-medium">
                    {curso.nome}
                    {curso.origem && (
                      <span className="block text-xs font-normal text-ufsj-gray">
                        grade herdada de {curso.origem}
                      </span>
                    )}
                  </td>
                  {curso.semestreId === null ? (
                    <td
                      colSpan={Math.max(maxPeriodos, 1)}
                      className="px-2 py-2 text-ufsj-gray/70"
                    >
                      Semestre não cadastrado para este curso
                    </td>
                  ) : opcoes.length === 0 ? (
                    <td
                      colSpan={Math.max(maxPeriodos, 1)}
                      className="px-2 py-2 text-ufsj-gray/70"
                    >
                      Nenhum PPC cadastrado
                    </td>
                  ) : (
                    <>
                      {faixas.map((faixa, idx) => {
                        const span = faixa.ate - faixa.de + 1;
                        const cor =
                          CORES_CHIP[
                            opcoes.indexOf(faixa.ano) % CORES_CHIP.length
                          ];
                        const livres = ppcsLivres(curso, anos);
                        const primeira = idx === 0;
                        const ultima = idx === faixas.length - 1;
                        // Borda esquerda: sempre há o que arrastar, exceto no
                        // primeiro chip quando não sobra PPC livre para criar
                        // um trecho no início.
                        const podeArrastarEsquerda = !primeira || livres.length > 0;
                        // Borda direita: idem, no último chip.
                        const podeArrastarDireita = !ultima || livres.length > 0;
                        return (
                          <td
                            key={faixa.ano}
                            colSpan={span}
                            style={fundoListrado(faixa.de, span)}
                            className="px-1 py-2"
                          >
                            <div
                              className={`relative flex h-8 items-center justify-center rounded-md border text-xs font-medium ${cor} ${
                                ocupado ? "opacity-70" : ""
                              }`}
                            >
                              {editando && podeArrastarEsquerda && (
                                <div
                                  title={
                                    primeira
                                      ? "Arraste para criar um trecho de outro PPC no início"
                                      : "Arraste para ajustar desde qual período este PPC vale"
                                  }
                                  onPointerDown={(e) =>
                                    iniciarArrasto(e, curso, idx, "esquerda", span)
                                  }
                                  className="absolute inset-y-0 left-0 z-10 flex w-3.5 cursor-col-resize touch-none items-center justify-center rounded-l-md hover:bg-ink/15"
                                >
                                  <Puxador />
                                </div>
                              )}
                              <span className="pointer-events-none px-2">
                                PPC{faixa.ano}
                                {editando && (
                                  <span aria-hidden className="ml-1 opacity-70">
                                    ▾
                                  </span>
                                )}
                              </span>
                              {editando && (
                              // O seletor cobre o chip inteiro (invisível): clicar em
                              // qualquer ponto, exceto nas bordas de arrasto (z-10),
                              // abre a lista de PPCs.
                              <select
                                value={faixa.ano}
                                disabled={ocupado}
                                aria-label={`${curso.nome}, períodos ${faixa.de} a ${faixa.ate}`}
                                onChange={(e) =>
                                  trocarPpc(curso, faixa, Number(e.target.value))
                                }
                                className="absolute inset-0 h-full w-full cursor-pointer appearance-none bg-transparent! opacity-0 focus:outline-none"
                              >
                                {opcoes.map((o) => (
                                  <option key={o} value={o}>
                                    PPC{o}
                                  </option>
                                ))}
                              </select>
                              )}
                              {editando && podeArrastarDireita && (
                                <div
                                  title={
                                    ultima
                                      ? "Arraste para criar um trecho de outro PPC no fim"
                                      : "Arraste para ajustar até qual período este PPC vale"
                                  }
                                  onPointerDown={(e) =>
                                    iniciarArrasto(e, curso, idx, "direita", span)
                                  }
                                  className="absolute inset-y-0 right-0 z-10 flex w-3.5 cursor-col-resize touch-none items-center justify-center rounded-r-md hover:bg-ink/15"
                                >
                                  <Puxador />
                                </div>
                              )}
                            </div>
                          </td>
                        );
                      })}
                      {maxPeriodos > curso.periodos && (
                        <td
                          colSpan={maxPeriodos - curso.periodos}
                          style={fundoListrado(
                            curso.periodos + 1,
                            maxPeriodos - curso.periodos,
                          )}
                        />
                      )}
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {confirmando && seletor && (
        <ModalConfirmacao
          titulo="Salvar as alterações de PPC por período?"
          rotuloConfirmar={salvando ? "Salvando…" : "Salvar alterações"}
          onCancelar={() => !salvando && setConfirmando(false)}
          onConfirmar={() => {
            if (!salvando) salvarTudo();
          }}
        >
          {/* O diálogo já envolve o texto num <p>: aqui só elementos inline. */}
          <span className="block">
            Curso(s) alterado(s): {modificados.map((c) => c.nome).join(", ")}.
          </span>
          <strong className="mt-2 block">
            Estas modificações afetam as ofertas do semestre {seletor.rotulo}:
            as disciplinas obrigatórias de cada período passam a ser as do PPC
            definido para ele.
          </strong>
        </ModalConfirmacao>
      )}
    </div>
  );
}
