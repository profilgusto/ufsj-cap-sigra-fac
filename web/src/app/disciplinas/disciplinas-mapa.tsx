"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  chaveNome,
  GRUPOS,
  metaDisciplina,
  ORDEM_GRUPOS,
} from "./mapa-metadados";
import { useQuickInfo, type Disciplina } from "./disciplinas-quick-info";

type Seta = {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  tipo: "pre" | "co" | "desbloqueia";
};

/**
 * Cópia leve de um card cujo destino da seta está fora da área visível
 * (rolagem horizontal). É desenhada grudada na borda visível, sobre a seta,
 * para revelar de qual disciplina se trata.
 */
type Fantasma = {
  id: string;
  x: number;
  y: number;
  nome: string;
  cor: string;
  tipo: "pre" | "co" | "desbloqueia" | "busca";
};

const COR_SETA: Record<Fantasma["tipo"], string> = {
  pre: "#c2393e",
  co: "#2563eb",
  desbloqueia: "#16a34a",
  busca: "#d97706",
};

// Altura estimada de um fantasma (w-32, até ~3 linhas) + folga.
const FANTASMA_GAP = 52;

/**
 * Afasta verticalmente fantasmas colados na mesma borda que ficariam
 * sobrepostos (destinos alinhados em relação ao card de origem). Em cada
 * borda, ordena por y e empurra para baixo os que violam o espaçamento
 * mínimo; se estourar o fim da grade, reacomoda o bloco para cima.
 */
function descolidir(fantasmas: Fantasma[], alturaGrade: number): Fantasma[] {
  const porBorda = new Map<number, Fantasma[]>();
  for (const f of fantasmas) {
    const grupo = porBorda.get(Math.round(f.x)) ?? [];
    grupo.push(f);
    porBorda.set(Math.round(f.x), grupo);
  }
  const resultado: Fantasma[] = [];
  for (const grupo of porBorda.values()) {
    if (grupo.length === 1) {
      resultado.push(grupo[0]);
      continue;
    }
    grupo.sort((a, b) => a.y - b.y);
    for (let i = 1; i < grupo.length; i++) {
      const minY = grupo[i - 1].y + FANTASMA_GAP;
      if (grupo[i].y < minY) grupo[i] = { ...grupo[i], y: minY };
    }
    // Se o bloco passou do fim da grade, sobe tudo o necessário (sem cruzar o topo).
    const excesso = grupo[grupo.length - 1].y - (alturaGrade - 20);
    if (excesso > 0) {
      const desloca = Math.min(excesso, grupo[0].y - 20);
      if (desloca > 0)
        for (let i = 0; i < grupo.length; i++)
          grupo[i] = { ...grupo[i], y: grupo[i].y - desloca };
    }
    resultado.push(...grupo);
  }
  return resultado;
}

function ordemPeriodo(p: string): number {
  const n = parseInt(p, 10);
  return Number.isNaN(n) ? 999 : n;
}

export function DisciplinasMapa({
  disciplinas,
  filtro = "",
  cursoSigla,
  modo = null,
  aoClicarCard,
}: {
  disciplinas: Disciplina[];
  filtro?: string;
  cursoSigla?: string;
  /** Ação ativa do modo edição; o clique no card passa a valer por `aoClicarCard`. */
  modo?: "editar" | "revisar" | "apagar" | null;
  aoClicarCard?: (e: React.MouseEvent, id: string) => void;
}) {
  const viewRef = useRef<HTMLDivElement>(null);
  const gradeRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef(new Map<string, HTMLElement>());
  // Mais colunas à direita? Mostra um degradê de dica de rolagem (só no celular).
  const [maisADireita, setMaisADireita] = useState(false);
  const [maisAEsquerda, setMaisAEsquerda] = useState(false);
  const [destaqueId, setDestaqueId] = useState<string | null>(null);
  const [setas, setSetas] = useState<Seta[]>([]);
  const [fantasmas, setFantasmas] = useState<Fantasma[]>([]);
  // Resultados da busca fora da área visível, grudados nas bordas do mapa.
  const [fantasmasBusca, setFantasmasBusca] = useState<Fantasma[]>([]);
  // Estado da caixa de informações e mapas de requisitos vêm do provider, para
  // que Lista e Equivalências reaproveitem a mesma caixa.
  const { abrir, porId, requisitos, desbloqueia } = useQuickInfo();

  const colunas = useMemo(() => {
    const porPeriodo = new Map<string, Disciplina[]>();
    for (const d of disciplinas) {
      // Períodos não numéricos ("–", "Optativa") viram uma única coluna.
      const chave = /^\d/.test(d.periodo) ? d.periodo : "optativas";
      const grupo = porPeriodo.get(chave) ?? [];
      grupo.push(d);
      porPeriodo.set(chave, grupo);
    }
    return [...porPeriodo.entries()]
      .sort(([a], [b]) => ordemPeriodo(a) - ordemPeriodo(b))
      .map(([periodo, itens]) => ({
        periodo,
        rotulo: /^\d/.test(periodo) ? `${periodo} Período` : "Optativas",
        itens: itens.sort((a, b) => {
          const ga = ORDEM_GRUPOS.indexOf(
            metaDisciplina(a.componenteCurricular, a.natureza, cursoSigla).grupo,
          );
          const gb = ORDEM_GRUPOS.indexOf(
            metaDisciplina(b.componenteCurricular, b.natureza, cursoSigla).grupo,
          );
          return (
            ga - gb ||
            a.componenteCurricular.localeCompare(b.componenteCurricular, "pt")
          );
        }),
      }));
  }, [disciplinas, cursoSigla]);

  /** Ids que casam com a busca — destacados quando não há hover ativo. */
  const encontradas = useMemo(() => {
    const termo = chaveNome(filtro);
    if (!termo) return null;
    return new Set(
      disciplinas
        .filter((d) => chaveNome(d.componenteCurricular).includes(termo))
        .map((d) => d.id),
    );
  }, [filtro, disciplinas]);

  /**
   * Ids destacados no hover: a disciplina, seus pré-requisitos, correquisitos
   * e as disciplinas que ela desbloqueia (das quais é pré-requisito).
   */
  const relacionadas = useMemo(() => {
    if (!destaqueId) return null;
    // Com busca ativa, o hover só vale para as disciplinas encontradas (cobre o
    // caso de a busca mudar com o mouse parado sobre um card que saiu do filtro).
    if (encontradas && !encontradas.has(destaqueId)) return null;
    const r = requisitos.get(destaqueId);
    return new Set([
      destaqueId,
      ...(r?.pre ?? []),
      ...(r?.co ?? []),
      ...(desbloqueia.get(destaqueId) ?? []),
    ]);
  }, [destaqueId, requisitos, desbloqueia, encontradas]);

  /**
   * Busca: resultados fora da faixa visível (rolagem horizontal) aparecem como
   * fantasmas na borda, na altura do próprio card. Recalculado a cada rolagem
   * ou redimensionamento, pois a borda visível muda em coordenadas da grade.
   */
  useEffect(() => {
    const view = viewRef.current;
    const grade = gradeRef.current;
    if (!view || !grade || !encontradas) return;
    let quadro = 0;
    const calcular = () => {
      const base = grade.getBoundingClientRect();
      const v = view.getBoundingClientRect();
      const visLeft = v.left - base.left;
      const visRight = v.right - base.left;
      const PAD = 8;
      const META_LARG = 64;
      const lista: Fantasma[] = [];
      for (const d of disciplinas) {
        if (!encontradas.has(d.id)) continue;
        const el = cardRefs.current.get(d.id);
        if (!el) continue;
        const r = el.getBoundingClientRect();
        const cx = r.left - base.left + r.width / 2;
        const cy = r.top - base.top + r.height / 2;
        const foraDir = cx > visRight - PAD;
        const foraEsq = cx < visLeft + PAD;
        if (!foraDir && !foraEsq) continue;
        lista.push({
          id: d.id,
          x: foraDir ? visRight - META_LARG - PAD : visLeft + META_LARG + PAD,
          y: Math.min(Math.max(cy, 20), base.height - 20),
          nome: d.componenteCurricular,
          cor: GRUPOS[
            metaDisciplina(d.componenteCurricular, d.natureza, cursoSigla).grupo
          ].cor,
          tipo: "busca",
        });
      }
      setFantasmasBusca(descolidir(lista, base.height));
    };
    const agendar = () => {
      cancelAnimationFrame(quadro);
      quadro = requestAnimationFrame(calcular);
    };
    agendar();
    view.addEventListener("scroll", agendar, { passive: true });
    window.addEventListener("resize", agendar);
    return () => {
      cancelAnimationFrame(quadro);
      view.removeEventListener("scroll", agendar);
      window.removeEventListener("resize", agendar);
    };
  }, [encontradas, disciplinas, cursoSigla]);

  // O hover tem prioridade sobre a busca (esmaece os resultados).
  const fantasmasVisiveis =
    relacionadas !== null
      ? fantasmas
      : encontradas
        ? fantasmasBusca
        : [];

  function aoEntrar(id: string) {
    // Com busca ativa, só as disciplinas encontradas reagem ao mouse.
    if (encontradas && !encontradas.has(id)) return;
    setDestaqueId(id);
    const grade = gradeRef.current;
    const alvo = cardRefs.current.get(id);
    if (!grade || !alvo) return;
    const base = grade.getBoundingClientRect();
    const medir = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      return {
        cx: r.left - base.left + r.width / 2,
        cy: r.top - base.top + r.height / 2,
        hw: r.width / 2,
        hh: r.height / 2,
        right: r.right - base.left,
      };
    };
    type Caixa = ReturnType<typeof medir>;
    // Ponto onde a semirreta que parte do centro do card, na direção (dx,dy),
    // cruza a borda do card — usado para "grudar" a seta na borda.
    const naBorda = (c: Caixa, dx: number, dy: number) => {
      const t = Math.min(
        dx === 0 ? Infinity : c.hw / Math.abs(dx),
        dy === 0 ? Infinity : c.hh / Math.abs(dy),
      );
      return { x: c.cx + dx * t, y: c.cy + dy * t };
    };
    // Faixa horizontal visível, em coordenadas da grade, para saber quais
    // cards ficaram fora da tela por causa da rolagem.
    const view = viewRef.current?.getBoundingClientRect();
    const visLeft = view ? view.left - base.left : 0;
    const visRight = view ? view.right - base.left : Infinity;
    const PAD = 8;
    const META_LARG = 64; // metade da largura do fantasma (w-32)
    const novosFantasmas: Fantasma[] = [];
    // Cria um fantasma se `outra` estiver fora da faixa visível; posiciona-o
    // grudado na borda, no ponto em que a reta alvo→outra cruza a borda.
    const talvezFantasma = (
      outra: Caixa,
      outraId: string,
      tipo: Fantasma["tipo"],
    ) => {
      const foraDir = outra.cx > visRight - PAD;
      const foraEsq = outra.cx < visLeft + PAD;
      if (!foraDir && !foraEsq) return;
      const d = porId.get(outraId);
      if (!d) return;
      const edgeX = foraDir
        ? visRight - META_LARG - PAD
        : visLeft + META_LARG + PAD;
      const dx = outra.cx - a.cx;
      const yBruto =
        Math.abs(dx) < 1
          ? outra.cy
          : a.cy + ((outra.cy - a.cy) * (edgeX - a.cx)) / dx;
      const y = Math.min(Math.max(yBruto, 20), base.height - 20);
      novosFantasmas.push({
        id: outraId,
        x: edgeX,
        y,
        nome: d.componenteCurricular,
        cor: GRUPOS[
          metaDisciplina(d.componenteCurricular, d.natureza, cursoSigla).grupo
        ].cor,
        tipo,
      });
    };
    const a = medir(alvo);
    const novas: Seta[] = [];
    const req = requisitos.get(id);
    // Pré-requisito: reta centro-a-centro recortada nas bordas. A seta entra
    // no ponto do alvo mais próximo da origem e sua ponta segue a direção.
    for (const origemId of req?.pre ?? []) {
      const el = cardRefs.current.get(origemId);
      if (!el) continue;
      const o = medir(el);
      const dx = a.cx - o.cx;
      const dy = a.cy - o.cy;
      const ini = naBorda(o, dx, dy);
      const fim = naBorda(a, -dx, -dy);
      novas.push({
        x1: ini.x,
        y1: ini.y,
        x2: fim.x,
        y2: fim.y,
        tipo: "pre",
      });
      talvezFantasma(o, origemId, "pre");
    }
    // Desbloqueia: reta do card atual até cada disciplina da qual ele é
    // pré-requisito. A ponta entra na borda do destino.
    for (const destinoId of desbloqueia.get(id) ?? []) {
      const el = cardRefs.current.get(destinoId);
      if (!el) continue;
      const t = medir(el);
      const dx = t.cx - a.cx;
      const dy = t.cy - a.cy;
      const ini = naBorda(a, dx, dy);
      const fim = naBorda(t, -dx, -dy);
      novas.push({
        x1: ini.x,
        y1: ini.y,
        x2: fim.x,
        y2: fim.y,
        tipo: "desbloqueia",
      });
      talvezFantasma(t, destinoId, "desbloqueia");
    }
    // Correquisito: sai e entra pela borda direita de ambos os cards.
    for (const origemId of req?.co ?? []) {
      const el = cardRefs.current.get(origemId);
      if (!el) continue;
      const o = medir(el);
      novas.push({
        x1: o.right,
        y1: o.cy,
        x2: a.right,
        y2: a.cy,
        tipo: "co",
      });
      talvezFantasma(o, origemId, "co");
    }
    setSetas(novas);
    setFantasmas(descolidir(novosFantasmas, base.height));
  }

  function aoSair() {
    setDestaqueId(null);
    setSetas([]);
    setFantasmas([]);
  }

  const renderCard = (d: Disciplina) => {
    const meta = metaDisciplina(d.componenteCurricular, d.natureza, cursoSigla);
    // Hover tem prioridade sobre a busca ao decidir o que destacar/esmaecer.
    const emHover = relacionadas !== null;
    const emBusca = !emHover && encontradas !== null;
    const esmaecida = emHover
      ? !relacionadas!.has(d.id)
      : emBusca
        ? !encontradas!.has(d.id)
        : false;
    const destacada =
      (emHover && destaqueId === d.id) ||
      (emBusca && encontradas!.has(d.id));
    return (
      <button
        key={d.id}
        ref={(el) => {
          if (el) cardRefs.current.set(d.id, el);
          else cardRefs.current.delete(d.id);
        }}
        type="button"
        data-quick-info-trigger
        onMouseEnter={() => aoEntrar(d.id)}
        onMouseLeave={aoSair}
        onFocus={() => aoEntrar(d.id)}
        onBlur={aoSair}
        onClickCapture={
          modo && aoClicarCard ? (e) => aoClicarCard(e, d.id) : undefined
        }
        onClick={(e) => abrir(d.id, e)}
        title={d.componenteCurricular}
        className={`group relative flex min-h-16 flex-col rounded border border-black/40 p-1.5 text-left text-[11px] leading-tight text-black shadow-sm transition-[opacity,box-shadow] duration-150 ${
          esmaecida
            ? "opacity-20"
            : destacada
              ? "z-10 shadow-md ring-2 ring-ufsj-red"
              : modo === "editar"
                ? "hover:ring-2 hover:ring-yellow-400"
                : modo === "revisar"
                  ? "hover:ring-2 hover:ring-blue-500"
                  : modo === "apagar"
                    ? "hover:ring-2 hover:ring-ufsj-red"
                    : ""
        }`}
        style={{ backgroundColor: GRUPOS[meta.grupo].cor }}
      >
        <span className="pr-6 font-medium">{d.componenteCurricular}</span>
        {meta.tipo && (
          <span className="absolute right-1 top-1 rounded-sm border border-black/40 bg-white/85 px-1 text-[10px] font-bold opacity-0 transition-opacity group-hover:opacity-100 group-focus:opacity-100">
            {meta.tipo}
          </span>
        )}
        <span className="mt-auto self-end rounded-sm border border-black/40 bg-white/85 px-1 text-[10px] font-bold opacity-0 transition-opacity group-hover:opacity-100 group-focus:opacity-100">
          {d.chTotal}
        </span>
      </button>
    );
  };

  const coluna = (
    chave: string,
    rotulo: string,
    itens: Disciplina[],
  ) => (
    <div key={chave} className="flex w-40 flex-col gap-2">
      <div className="rounded border border-ufsj-gray/50 bg-card px-2 py-1 text-center text-xs font-bold uppercase">
        {rotulo}
      </div>
      <div className="flex flex-col gap-2">{itens.map(renderCard)}</div>
    </div>
  );

  function atualizarDica() {
    const v = viewRef.current;
    if (!v) return;
    setMaisADireita(v.scrollLeft + v.clientWidth < v.scrollWidth - 4);
    setMaisAEsquerda(v.scrollLeft > 4);
  }

  // Recalcula a dica quando o mapa muda de tamanho (fontes que terminam de
  // carregar, rotação do aparelho, busca filtrando cards) — o cálculo só na
  // montagem/rolagem falhava em alguns navegadores móveis.
  useEffect(() => {
    const v = viewRef.current;
    if (!v || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => atualizarDica());
    ro.observe(v);
    if (v.firstElementChild) ro.observe(v.firstElementChild);
    return () => ro.disconnect();
  }, []);

  // Setas do celular: avançam/voltam quase uma tela de colunas.
  function rolar(sentido: 1 | -1) {
    const v = viewRef.current;
    if (v) v.scrollBy({ left: sentido * (v.clientWidth - 40), behavior: "smooth" });
  }

  return (
    <div className="relative">
    {maisADireita && !maisAEsquerda && (
      <p
        role="note"
        className="mb-2 flex items-center justify-center gap-1.5 text-xs font-medium text-ufsj-gray sm:hidden"
      >
        Deslize para o lado para ver os demais períodos
        <span aria-hidden className="animate-pulse text-accent">→</span>
      </p>
    )}
    <div
      ref={(el) => {
        viewRef.current = el;
        if (el) queueMicrotask(atualizarDica);
      }}
      onScroll={atualizarDica}
      className="overflow-x-auto pb-2"
    >
      <div ref={gradeRef} className="relative flex w-max items-start gap-3">
        {colunas.map((c) => {
          const optativas = !/^\d/.test(c.periodo);
          if (!optativas) return coluna(c.periodo, c.rotulo, c.itens);
          // Optativas: nova subcoluna a cada 9 disciplinas, sob um único título.
          const blocos: Disciplina[][] = [];
          for (let i = 0; i < c.itens.length; i += 9) {
            blocos.push(c.itens.slice(i, i + 9));
          }
          return (
            <div key={c.periodo} className="flex flex-col gap-2">
              <div className="rounded border border-ufsj-gray/50 bg-card px-2 py-1 text-center text-xs font-bold uppercase">
                {c.rotulo}
              </div>
              <div className="flex items-start gap-3">
                {blocos.map((bloco, i) => (
                  <div key={i} className="flex w-40 flex-col gap-2">
                    {bloco.map(renderCard)}
                  </div>
                ))}
              </div>
            </div>
          );
        })}

        <svg
          aria-hidden
          className="pointer-events-none absolute inset-0 z-20 h-full w-full"
        >
          <defs>
            <marker
              id="mapa-seta"
              viewBox="0 0 8 8"
              refX="7"
              refY="4"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M0,0 L8,4 L0,8 z" fill="#c2393e" />
            </marker>
            <marker
              id="mapa-seta-co"
              viewBox="0 0 8 8"
              refX="7"
              refY="4"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M0,0 L8,4 L0,8 z" fill="#2563eb" />
            </marker>
            <marker
              id="mapa-seta-desbloqueia"
              viewBox="0 0 8 8"
              refX="7"
              refY="4"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M0,0 L8,4 L0,8 z" fill="#16a34a" />
            </marker>
          </defs>
          {(relacionadas ? setas : []).map((s, i) => {
            if (s.tipo === "co") {
              // correquisito: laço que sai/entra pela direita dos dois cards
              const bulge = Math.max(s.x1, s.x2) + 48;
              return (
                <path
                  key={i}
                  d={`M ${s.x1} ${s.y1} C ${bulge} ${s.y1}, ${bulge} ${s.y2}, ${s.x2} ${s.y2}`}
                  fill="none"
                  stroke="#2563eb"
                  strokeWidth="2"
                  markerStart="url(#mapa-seta-co)"
                  markerEnd="url(#mapa-seta-co)"
                />
              );
            }
            const verde = s.tipo === "desbloqueia";
            return (
              <line
                key={i}
                x1={s.x1}
                y1={s.y1}
                x2={s.x2}
                y2={s.y2}
                stroke={verde ? "#16a34a" : "#c2393e"}
                strokeWidth="2"
                markerEnd={
                  verde ? "url(#mapa-seta-desbloqueia)" : "url(#mapa-seta)"
                }
              />
            );
          })}
        </svg>

        {fantasmasVisiveis.map((f) => (
          <div
            key={f.id}
            className="pointer-events-none absolute z-30 w-32 -translate-x-1/2 -translate-y-1/2 rounded p-1.5 text-[11px] font-medium leading-tight text-black shadow-lg"
            style={{
              left: f.x,
              top: f.y,
              backgroundColor: f.cor,
              border: `2px solid ${COR_SETA[f.tipo]}`,
            }}
          >
            {f.nome}
          </div>
        ))}
      </div>

    </div>
      {(maisADireita || maisAEsquerda) && (
        <>
          {/* Degradê de dica na borda direita enquanto houver mais colunas. */}
          {maisADireita && (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-card to-transparent sm:hidden"
            />
          )}
          {/* Setas fixas à meia altura do mapa; esmaecem sem mais períodos. */}
          <button
            type="button"
            onClick={() => rolar(-1)}
            disabled={!maisAEsquerda}
            aria-label="Ver os períodos anteriores"
            className="absolute left-1 top-1/2 z-30 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-ufsj-red/90 text-white shadow-lg transition-opacity disabled:pointer-events-none disabled:opacity-25 sm:hidden"
          >
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M15 6l-6 6 6 6" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => rolar(1)}
            disabled={!maisADireita}
            aria-label="Ver os próximos períodos"
            className="absolute right-1 top-1/2 z-30 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-ufsj-red/90 text-white shadow-lg transition-opacity disabled:pointer-events-none disabled:opacity-25 sm:hidden"
          >
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M9 6l6 6-6 6" />
            </svg>
          </button>
        </>
      )}
    </div>
  );
}

/** Legenda das cores de seta do mapa. */
export function LegendaMapa({ className = "" }: { className?: string }) {
  return (
    <div
      className={`rounded border border-ufsj-gray/40 bg-card px-3 py-1.5 ${className}`}
    >
      <div className="mb-1 text-center text-[11px] font-bold uppercase text-ufsj-gray">
        Legenda
      </div>
      <ul className="flex flex-col gap-1 text-xs text-ufsj-gray">
        {(
          [
            ["#c2393e", "Pré-requisito"],
            ["#16a34a", "Desbloqueia"],
            ["#2563eb", "Correquisito"],
          ] as const
        ).map(([cor, rotulo]) => (
          <li key={rotulo} className="flex items-center gap-2 whitespace-nowrap">
            <svg aria-hidden width="26" height="10" className="shrink-0">
              <line x1="0" y1="5" x2="18" y2="5" stroke={cor} strokeWidth="2" />
              <path d="M18,1 L26,5 L18,9 z" fill={cor} />
            </svg>
            {rotulo}
          </li>
        ))}
      </ul>
    </div>
  );
}
