"use client";

import Link from "next/link";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { chaveNome, GRUPOS, metaDisciplina } from "./mapa-metadados";
import { trechosRequisito, type Candidata } from "./requisitos";
import type { ItemEquivalencia } from "./equivalencias";
import { DisciplinaDetalheModal } from "./disciplina-detalhe-modal";

export type Disciplina = {
  id: string;
  componenteCurricular: string;
  periodo: string;
  chTotal: number;
  chTeorica: number | null;
  chPratica: number | null;
  unidadeAcademica: string;
  natureza: string;
  preRequisito: string;
  correquisito: string;
};

/**
 * Um conjunto de disciplinas de um mesmo currículo. Os requisitos são
 * resolvidos dentro do próprio conjunto (uma citação só casa com disciplinas
 * do mesmo PPC). A caixa de informações usa `anoPpc` e o mapa de equivalentes
 * (por id) para rotular e linkar as equivalentes no outro currículo.
 */
export type ConjuntoDisciplinas = {
  disciplinas: Disciplina[];
  anoPpc?: number;
};

/**
 * Caixa de "informações rápidas" ancorada perto do cursor (posição `fixed`).
 * `pilha` guarda as disciplinas vistas antes da atual dentro da própria caixa
 * (ao clicar num requisito/equivalente), para o botão "Retornar".
 */
type Caixa = { id: string; x: number; y: number; pilha: string[] };

type Relacoes = { pre: string[]; co: string[] };

type QuickInfoContextValue = {
  /** Abre (ou fecha, se já aberta na mesma disciplina) a caixa de infos. */
  abrir: (id: string, e: React.MouseEvent<HTMLElement>) => void;
  fechar: () => void;
  porId: Map<string, Disciplina>;
  requisitos: Map<string, Relacoes>;
  desbloqueia: Map<string, string[]>;
  /** Nomes conhecidos (um por nome, o do PPC mais novo) para casar texto livre. */
  candidatas: Candidata[];
  /**
   * Id da disciplina a partir de um rótulo textual — com ou sem o sufixo de
   * currículo ("Cálculo I — PPC 2023"). Sem o sufixo, resolve pelo PPC mais
   * novo em que o nome existe. `undefined` quando o nome é desconhecido.
   */
  resolver: (rotulo: string) => string | undefined;
};

/** Sufixo de currículo dos rótulos gravados nas solicitações ("— PPC 2023"). */
const SUFIXO_PPC = /\s*[—–-]\s*PPC\s*(\d{4})\s*$/u;

const QuickInfoContext = createContext<QuickInfoContextValue | null>(null);

/** Acesso à caixa de informações rápidas. Deve estar dentro de um provider. */
export function useQuickInfo(): QuickInfoContextValue {
  const ctx = useContext(QuickInfoContext);
  if (!ctx)
    throw new Error("useQuickInfo precisa estar dentro de <QuickInfoProvider>");
  return ctx;
}

/**
 * Extrai, de um texto livre de pré/correquisito ("Resistência dos Materiais
 * e Projeto e Computação Gráfica I"), os ids das disciplinas citadas.
 * Casa os nomes conhecidos do maior para o menor, apagando o trecho casado,
 * para que "Circuitos Elétricos I" não case dentro de "Circuitos Elétricos II".
 */
function resolverRequisitos(
  texto: string,
  candidatas: { id: string; chave: string }[],
  ignorarId: string,
): string[] {
  let resto = chaveNome(texto);
  if (!resto || resto === "nao ha") return [];
  const ids: string[] = [];
  for (const c of candidatas) {
    if (c.id === ignorarId) continue;
    const pos = resto.indexOf(c.chave);
    if (pos === -1) continue;
    ids.push(c.id);
    resto =
      resto.slice(0, pos) +
      " ".repeat(c.chave.length) +
      resto.slice(pos + c.chave.length);
  }
  return ids;
}

/**
 * Provê a caixa de "informações rápidas" (reaproveitada do mapa curricular)
 * aos componentes descendentes. Qualquer nome de disciplina pode chamar
 * `abrir(id, evento)` para exibi-la; o Mapa também usa `requisitos`/
 * `desbloqueia`/`porId` daqui para desenhar as setas.
 */
export function QuickInfoProvider({
  conjuntos,
  equivalentesPorId = {},
  voltarUrl,
  cursoSigla,
  detalheSobreposto = false,
  children,
}: {
  conjuntos: ConjuntoDisciplinas[];
  /** id da disciplina → equivalentes no outro currículo (nome/CH/id). */
  equivalentesPorId?: Record<string, ItemEquivalencia[]>;
  voltarUrl?: string;
  /** Curso ativo, para a cor da disciplina seguir o mesmo critério do mapa. */
  cursoSigla?: string;
  /**
   * "Ver detalhes da disciplina" abre um modal sobreposto em vez de navegar
   * para `/disciplinas/[id]` — usado na análise de solicitações, onde sair da
   * página perderia o contexto.
   */
  detalheSobreposto?: boolean;
  children: ReactNode;
}) {
  const [caixa, setCaixa] = useState<Caixa | null>(null);
  const caixaRef = useRef<HTMLDivElement>(null);
  const [detalheId, setDetalheId] = useState<string | null>(null);

  const { porId, requisitos, desbloqueia, metaPpc, porChave, candidatas } = useMemo(() => {
    const porId = new Map<string, Disciplina>();
    const requisitos = new Map<string, Relacoes>();
    // Índice reverso: para cada disciplina, quais outras a têm como pré-requisito.
    const desbloqueia = new Map<string, string[]>();
    // id da disciplina → ano do seu PPC.
    const metaPpc = new Map<string, number | undefined>();
    // chave do nome → ocorrências (uma por PPC), da mais nova para a mais antiga.
    const porChave = new Map<string, { id: string; ano?: number }[]>();

    for (const conjunto of conjuntos) {
      const candidatas = conjunto.disciplinas
        .map((d) => ({ id: d.id, chave: chaveNome(d.componenteCurricular) }))
        .sort((a, b) => b.chave.length - a.chave.length);
      for (const d of conjunto.disciplinas) {
        porId.set(d.id, d);
        metaPpc.set(d.id, conjunto.anoPpc);
        const chave = chaveNome(d.componenteCurricular);
        const ocorrencias = porChave.get(chave) ?? [];
        ocorrencias.push({ id: d.id, ano: conjunto.anoPpc });
        porChave.set(chave, ocorrencias);
        const pre = resolverRequisitos(d.preRequisito, candidatas, d.id);
        requisitos.set(d.id, {
          pre,
          co: resolverRequisitos(d.correquisito, candidatas, d.id),
        });
        for (const preId of pre) {
          const lista = desbloqueia.get(preId) ?? [];
          lista.push(d.id);
          desbloqueia.set(preId, lista);
        }
      }
    }

    // Homônimas entre currículos: a mais nova primeiro, para ser a escolhida
    // quando o rótulo não diz o PPC.
    for (const ocorrencias of porChave.values())
      ocorrencias.sort((a, b) => (b.ano ?? 0) - (a.ano ?? 0));

    // Um único id por nome (o do PPC mais novo) — casar texto livre contra as
    // duas homônimas só produziria escolha arbitrária.
    const candidatas: Candidata[] = [...porChave]
      .map(([chave, ocorrencias]) => ({ id: ocorrencias[0].id, chave }))
      .sort((a, b) => b.chave.length - a.chave.length);

    return { porId, requisitos, desbloqueia, metaPpc, porChave, candidatas };
  }, [conjuntos]);

  const resolver = useCallback(
    (rotulo: string) => {
      const m = SUFIXO_PPC.exec(rotulo);
      const ocorrencias = porChave.get(
        chaveNome(m ? rotulo.slice(0, m.index) : rotulo),
      );
      if (!ocorrencias || ocorrencias.length === 0) return undefined;
      const ano = m ? Number(m[1]) : undefined;
      return (
        ocorrencias.find((o) => o.ano === ano)?.id ?? ocorrencias[0].id
      );
    },
    [porChave],
  );

  // Fecha a caixa ao clicar fora dela (exceto em outro gatilho, que a
  // reposiciona), ao rolar (a âncora `fixed` descolaria) ou ao teclar Esc.
  useEffect(() => {
    if (!caixa) return;
    const aoApontar = (e: PointerEvent) => {
      const alvo = e.target as HTMLElement;
      if (caixaRef.current?.contains(alvo)) return;
      if (alvo.closest("[data-quick-info-trigger]")) return;
      setCaixa(null);
    };
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCaixa(null);
    };
    const aoRolar = () => setCaixa(null);
    document.addEventListener("pointerdown", aoApontar);
    document.addEventListener("keydown", aoTeclar);
    window.addEventListener("scroll", aoRolar, true);
    return () => {
      document.removeEventListener("pointerdown", aoApontar);
      document.removeEventListener("keydown", aoTeclar);
      window.removeEventListener("scroll", aoRolar, true);
    };
  }, [caixa]);

  const abrir = useCallback(
    (id: string, e: React.MouseEvent<HTMLElement>) => {
      if (!porId.has(id)) return;
      // Teclado (Enter/Espaço) não traz coordenadas do cursor: ancora a caixa
      // no próprio gatilho. Acionar o mesmo item de novo a fecha.
      const teclado = e.detail === 0;
      const r = e.currentTarget.getBoundingClientRect();
      const x = teclado ? r.right : e.clientX;
      const y = teclado ? r.top : e.clientY;
      setCaixa((atual) =>
        atual?.id === id ? null : { id, x, y, pilha: [] },
      );
    },
    [porId],
  );

  const fechar = useCallback(() => setCaixa(null), []);

  // Troca a disciplina exibida dentro da própria caixa (sem navegar de página),
  // empilhando a atual para o botão "Retornar". Mantém a âncora (x, y).
  const navegar = useCallback(
    (id: string) => {
      setCaixa((atual) => {
        if (!atual || !porId.has(id) || atual.id === id) return atual;
        return { ...atual, id, pilha: [...atual.pilha, atual.id] };
      });
    },
    [porId],
  );

  const voltar = useCallback(() => {
    setCaixa((atual) => {
      if (!atual || atual.pilha.length === 0) return atual;
      const pilha = atual.pilha.slice();
      const id = pilha.pop()!;
      return { ...atual, id, pilha };
    });
  }, []);

  const detalheUrl = (id: string) =>
    voltarUrl
      ? `/disciplinas/${id}?voltar=${encodeURIComponent(voltarUrl)}`
      : `/disciplinas/${id}`;

  /** Bloco de pré/correquisito da caixa: nomes resolvidos + equivalentes. */
  const renderRequisito = (
    ids: string[],
    bruto: string,
    rotulo: string,
    anoPpc: number | undefined,
    mostrarEquivalentes = true,
  ) => {
    const outroAno = anoPpc === 2010 ? 2023 : 2010;
    const vazio =
      ids.length === 0 && (!bruto.trim() || chaveNome(bruto) === "nao ha");
    return (
      <div>
        <div className="text-[11px] font-bold uppercase tracking-wide text-ufsj-gray">
          {rotulo}
        </div>
        {vazio ? (
          <p className="text-ufsj-gray/50">não há</p>
        ) : ids.length === 0 ? (
          <p>{bruto}</p>
        ) : (
          <ul className="mt-0.5 space-y-1">
            {ids.map((rid) => {
              const rd = porId.get(rid);
              if (!rd) return null;
              const eqs: ItemEquivalencia[] = mostrarEquivalentes
                ? equivalentesPorId[rid] ?? []
                : [];
              return (
                <li key={rid}>
                  <button
                    type="button"
                    onClick={() => navegar(rid)}
                    className="text-left font-medium text-accent hover:underline"
                  >
                    {rd.componenteCurricular}
                    {anoPpc ? ` · PPC ${anoPpc}` : ""}
                  </button>
                  {eqs.map((e) => (
                    // Equivalente no outro currículo: já vem com o id resolvido.
                    <div key={e.id} className="pl-3">
                      <button
                        type="button"
                        onClick={() => navegar(e.id)}
                        className="text-left text-ufsj-gray/60 hover:text-ufsj-gray hover:underline"
                      >
                        {`${e.nome} · PPC ${outroAno}`}
                      </button>
                    </div>
                  ))}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  };

  const renderCaixa = () => {
    if (!caixa || typeof document === "undefined") return null;
    const d = porId.get(caixa.id);
    if (!d) return null;
    const req = requisitos.get(caixa.id);
    const meta = metaDisciplina(d.componenteCurricular, d.natureza, cursoSigla);
    const anoPpc = metaPpc.get(caixa.id);
    const outroAno = anoPpc === 2010 ? 2023 : 2010;
    // Equivalentes da própria disciplina, exibidas sob o título.
    const equivalentes = anoPpc ? equivalentesPorId[caixa.id] ?? [] : [];
    const BOX_W = 288; // w-72
    const left = Math.max(
      8,
      Math.min(caixa.x + 14, window.innerWidth - BOX_W - 8),
    );
    // Abre para cima quando o clique cai na metade inferior da janela.
    const acima = caixa.y > window.innerHeight * 0.55;
    // Portal para o <body>: um ancestral com `transform` faria o
    // `position: fixed` ancorar nele em vez de na viewport, deslocando a caixa.
    return createPortal(
      <div
        ref={caixaRef}
        role="dialog"
        // Marca a caixa aberta para quem também escuta Esc (ex.: o modal de
        // análise de solicitação) não fechar junto — ver DetalheModal.
        data-quick-info-caixa
        className="fixed z-50 max-h-[70vh] w-72 overflow-y-auto rounded-lg border border-ufsj-gray/30 bg-card p-3 text-xs text-ink shadow-xl"
        style={{
          left,
          ...(acima
            ? { bottom: window.innerHeight - caixa.y + 14 }
            : { top: caixa.y + 14 }),
        }}
      >
        {caixa.pilha.length > 0 && (
          <button
            type="button"
            onClick={voltar}
            className="mb-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-ufsj-gray hover:text-accent"
          >
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              className="h-3 w-3"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M15 18l-6-6 6-6" />
            </svg>
            Retornar
          </button>
        )}
        <div className="flex items-start gap-2">
          <span
            aria-hidden
            className="mt-0.5 h-3 w-3 shrink-0 rounded-sm border border-black/30"
            style={{ backgroundColor: GRUPOS[meta.grupo].cor }}
          />
          <div className="flex-1">
            <h3 className="text-sm font-bold leading-tight">
              {d.componenteCurricular}
              {anoPpc ? ` · PPC ${anoPpc}` : ""}
            </h3>
            {equivalentes.length > 0 && (
              <ul className="mt-0.5 space-y-0.5 leading-tight">
                {equivalentes.map((e) => (
                  <li key={e.id}>
                    <button
                      type="button"
                      onClick={() => navegar(e.id)}
                      className="text-left text-ufsj-gray/60 hover:text-ufsj-gray hover:underline"
                    >
                      {`${e.nome} · PPC ${outroAno}`}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {(() => {
            const classe =
              "group/link relative shrink-0 rounded p-0.5 text-ufsj-gray transition-colors hover:bg-ufsj-red/10 hover:text-accent";
            const conteudo = (
              <>
                <svg
                  aria-hidden
                  viewBox="0 0 24 24"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M14 3v4a1 1 0 0 0 1 1h4" />
                  <path d="M17 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2z" />
                  <path d="M9 9h1" />
                  <path d="M9 13h6" />
                  <path d="M9 17h6" />
                </svg>
                {/* Balão de dica: surge na hora (sem delay do title nativo). */}
                <span
                  role="tooltip"
                  className="pointer-events-none absolute right-0 top-full z-10 mt-1.5 whitespace-nowrap rounded-md bg-ufsj-gray px-2 py-1 text-[11px] font-medium text-white opacity-0 shadow-md transition-opacity duration-75 group-hover/link:opacity-100 group-focus-visible/link:opacity-100"
                >
                  <span
                    aria-hidden
                    className="absolute -top-1 right-2 h-2 w-2 rotate-45 bg-ufsj-gray"
                  />
                  Ver detalhes da disciplina
                </span>
              </>
            );
            // Na análise de solicitação, abre os detalhes sobrepostos (sem sair
            // da página); nas telas de disciplinas, navega normalmente.
            return detalheSobreposto ? (
              <button
                type="button"
                aria-label="Ver detalhes da disciplina"
                className={classe}
                onClick={() => {
                  setDetalheId(caixa.id);
                  setCaixa(null);
                }}
              >
                {conteudo}
              </button>
            ) : (
              <Link
                href={detalheUrl(caixa.id)}
                aria-label="Ver detalhes da disciplina"
                className={classe}
              >
                {conteudo}
              </Link>
            );
          })()}
        </div>

        <table className="mt-2 w-full border-collapse text-center text-[11px]">
          <thead className="text-ufsj-gray">
            <tr>
              <th
                rowSpan={2}
                className="border-r border-ufsj-gray/20 px-1 align-middle font-medium"
              >
                Dep.
              </th>
              <th colSpan={3} className="px-1 pb-0.5 font-medium">
                CH
              </th>
            </tr>
            <tr>
              <th className="px-1 pb-0.5 font-normal">Teo.</th>
              <th className="px-1 pb-0.5 font-normal">Pr.</th>
              <th className="px-1 pb-0.5 font-normal">Total</th>
            </tr>
          </thead>
          <tbody className="font-medium">
            <tr>
              <td className="border-r border-t border-ufsj-gray/20 px-1 py-0.5">
                {d.unidadeAcademica || "—"}
              </td>
              <td className="border-t border-ufsj-gray/20 px-1 py-0.5">
                {d.chTeorica ?? "—"}
              </td>
              <td className="border-t border-ufsj-gray/20 px-1 py-0.5">
                {d.chPratica ?? "—"}
              </td>
              <td className="border-t border-ufsj-gray/20 px-1 py-0.5">
                {d.chTotal}
              </td>
            </tr>
          </tbody>
        </table>

        <div className="mt-2 space-y-2 border-t border-ufsj-gray/20 pt-2">
          {renderRequisito(
            req?.pre ?? [],
            d.preRequisito,
            "Pré-requisito",
            anoPpc,
          )}
          {renderRequisito(
            req?.co ?? [],
            d.correquisito,
            "Correquisito",
            anoPpc,
          )}
          {/* No PPC 2023 a seção Desbloqueia omite as equivalentes de 2010. */}
          {renderRequisito(
            desbloqueia.get(caixa.id) ?? [],
            "",
            "Desbloqueia",
            anoPpc,
            anoPpc !== 2023,
          )}
        </div>
      </div>,
      document.body,
    );
  };

  return (
    <QuickInfoContext.Provider
      value={{
        abrir,
        fechar,
        porId,
        requisitos,
        desbloqueia,
        candidatas,
        resolver,
      }}
    >
      {children}
      {renderCaixa()}
      {detalheId && (
        <DisciplinaDetalheModal
          id={detalheId}
          onClose={() => setDetalheId(null)}
        />
      )}
    </QuickInfoContext.Provider>
  );
}

/**
 * Nome de disciplina que abre a caixa de informações rápidas ao ser clicado.
 * O clique morre aqui (sem borbulhar nem disparar a ação padrão do ancestral),
 * para que o gatilho possa viver dentro de um `<summary>`, de uma linha
 * clicável ou de um `<label>` sem também acioná-los.
 */
export function GatilhoDisciplina({
  id,
  className = "",
  children,
}: {
  id: string;
  className?: string;
  children: ReactNode;
}) {
  const { abrir } = useQuickInfo();
  return (
    <button
      type="button"
      data-quick-info-trigger
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        abrir(id, e);
      }}
      className={`text-left hover:text-accent hover:underline ${className}`}
    >
      {children}
    </button>
  );
}

/**
 * Rótulo de uma disciplina (com ou sem o sufixo "— PPC 2023"): vira gatilho da
 * caixa de informações quando o nome é reconhecido, senão fica texto puro.
 */
export function RotuloDisciplina({
  rotulo,
  className,
}: {
  rotulo: string;
  className?: string;
}) {
  const { resolver } = useQuickInfo();
  const id = resolver(rotulo);
  if (!id) return <>{rotulo}</>;
  return (
    <GatilhoDisciplina id={id} className={className}>
      {rotulo}
    </GatilhoDisciplina>
  );
}

/**
 * Texto livre (um requisito do PPC, um campo de solicitação) com os nomes de
 * disciplinas reconhecidos transformados em gatilhos da caixa de informações.
 * Sem `candidatas` explícitas, usa as do provider (um id por nome).
 */
export function TextoComDisciplinas({
  texto,
  candidatas,
}: {
  texto: string;
  candidatas?: Candidata[];
}) {
  const { candidatas: doProvider } = useQuickInfo();
  return (
    <>
      {trechosRequisito(texto, candidatas ?? doProvider).map((t, i) =>
        t.id ? (
          <GatilhoDisciplina key={i} id={t.id}>
            {t.texto}
          </GatilhoDisciplina>
        ) : (
          <span key={i}>{t.texto}</span>
        ),
      )}
    </>
  );
}
