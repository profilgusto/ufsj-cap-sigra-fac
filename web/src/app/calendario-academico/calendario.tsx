"use client";

import { useEffect, useMemo, useState } from "react";
import {
  EVENTOS_CALENDARIO,
  PDFS_CALENDARIO,
  TIPOS_EVENTO,
  type EventoCalendario,
  type TipoEvento,
} from "@/lib/calendario-academico";

const MESES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];
const DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const ANO_MIN = 2026;
const ANO_MAX = 2027;

const iso = (a: number, m: number, d: number) =>
  `${a}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

function formatarCompleta(data: string) {
  const [a, m, d] = data.split("-");
  return `${d}/${m}/${a}`;
}

function intervaloCompleto(ev: EventoCalendario) {
  return ev.fim && ev.fim !== ev.inicio
    ? `${formatarCompleta(ev.inicio)} a ${formatarCompleta(ev.fim)}`
    : formatarCompleta(ev.inicio);
}

const cobre = (ev: EventoCalendario, dia: string) =>
  dia >= ev.inicio && dia <= (ev.fim ?? ev.inicio);

type Segmento = {
  id: number;
  evento: EventoCalendario;
  /** Colunas (0 = domingo) em que o chip começa e termina nesta semana. */
  inicio: number;
  fim: number;
  lane: number;
  /** O evento continua da semana/dia anterior / segue depois. */
  antes: boolean;
  depois: boolean;
};

/** Prioridade da cor do dia quando há vários eventos. */
const PRIORIDADE: TipoEvento[] = ["feriado", "recesso", "periodo", "evento", "prazo"];

/** `hojeIso`: data de hoje em Brasília (AAAA-MM-DD), calculada no servidor. */
export function CalendarioAcademico({
  hoje: hojeIso,
  embutido = false,
}: {
  hoje: string;
  /** Dentro de um card de outra página (portal público): sem moldura própria e sem links para os PDFs (exigem login). */
  embutido?: boolean;
}) {
  const [anoHoje, mesHoje] = hojeIso.split("-").map(Number);
  // Evento aberto no balão: "AAAA-MM-DD|índice".
  const [balao, setBalao] = useState<string | null>(null);
  useEffect(() => {
    if (balao === null) return;
    const fora = (ev: MouseEvent) => {
      if (!(ev.target as HTMLElement).closest("[data-balao-area]")) setBalao(null);
    };
    const esc = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setBalao(null);
    };
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [balao]);
  const hojeNoIntervalo = anoHoje >= ANO_MIN && anoHoje <= ANO_MAX;
  const [ano, setAno] = useState(
    Math.min(Math.max(anoHoje, ANO_MIN), ANO_MAX),
  );
  const [mes, setMes] = useState(hojeNoIntervalo ? mesHoje - 1 : 0);
  const [filtros, setFiltros] = useState<Set<TipoEvento>>(
    new Set(PRIORIDADE),
  );
  const [expandido, setExpandido] = useState<number | null>(null);
  const [visao, setVisao] = useState<"calendario" | "agenda">("calendario");
  const [selecionado, setSelecionado] = useState<string | null>(null);

  const eventosVisiveis = useMemo(
    () => EVENTOS_CALENDARIO.filter((e) => filtros.has(e.tipo)),
    [filtros],
  );

  const primeiro = new Date(ano, mes, 1).getDay();
  const diasNoMes = new Date(ano, mes + 1, 0).getDate();

  function ir(m: number, a: number) {
    if (a < ANO_MIN || a > ANO_MAX) return;
    setMes(m);
    setAno(a);
    setExpandido(null);
    setBalao(null);
    setSelecionado(null);
  }
  function mover(delta: number) {
    const t = ano * 12 + mes + delta;
    ir(t % 12, Math.floor(t / 12));
  }
  function irHoje() {
    if (hojeNoIntervalo) ir(mesHoje - 1, anoHoje);
  }

  function alternar(t: TipoEvento) {
    setFiltros((f) => {
      const n = new Set(f);
      if (n.has(t)) n.delete(t);
      else n.add(t);
      return n;
    });
  }

  // Células do mês, completadas até fechar a última semana.
  const celulas: (number | null)[] = [
    ...Array<null>(primeiro).fill(null),
    ...Array.from({ length: diasNoMes }, (_, i) => i + 1),
  ];
  while (celulas.length % 7 !== 0) celulas.push(null);

  const inicioMes = iso(ano, mes, 1);
  const fimMes = iso(ano, mes, diasNoMes);
  const eventosDoMes = eventosVisiveis
    .filter((e) => e.inicio <= fimMes && (e.fim ?? e.inicio) >= inicioMes)
    .sort((a, b) => a.inicio.localeCompare(b.inicio));
  const listados = selecionado
    ? eventosVisiveis.filter((e) => cobre(e, selecionado))
    : eventosDoMes;

  // Linha do "Hoje" na agenda: entra antes do primeiro evento que começa depois
  // de hoje (só quando hoje está no mês aberto e nenhum dia foi selecionado).
  const hojeNoMes = hojeIso >= inicioMes && hojeIso <= fimMes;
  const posHoje =
    hojeNoMes && !selecionado
      ? (() => {
          const k = listados.findIndex((e) => e.inicio > hojeIso);
          return k === -1 ? listados.length : k;
        })()
      : -1;
  const linhaHoje = (
    <li key="hoje" aria-label="Hoje" className="flex items-center gap-2">
      <span className="text-[11px] font-bold text-ufsj-red">Hoje</span>
      <span className="h-0.5 flex-1 rounded bg-ufsj-red" />
    </li>
  );

  const MAX_LANES = 3;

  // Por semana: um segmento por evento (vários dias seguidos = um só chip que
  // se estende pelas colunas), distribuído em faixas sem sobreposição.
  const semanas = Array.from({ length: celulas.length / 7 }, (_, w) => {
    const segmentos: Segmento[] = [];
    eventosVisiveis.forEach((evento, id) => {
      let inicio = -1;
      let fim = -1;
      for (let c = 0; c < 7; c++) {
        const dia = celulas[w * 7 + c];
        if (dia !== null && cobre(evento, iso(ano, mes, dia))) {
          if (inicio < 0) inicio = c;
          fim = c;
        }
      }
      if (inicio < 0) return;
      segmentos.push({
        id,
        evento,
        inicio,
        fim,
        lane: 0,
        antes: evento.inicio < iso(ano, mes, celulas[w * 7 + inicio] as number),
        depois:
          (evento.fim ?? evento.inicio) >
          iso(ano, mes, celulas[w * 7 + fim] as number),
      });
    });
    segmentos.sort(
      (a, b) =>
        a.inicio - b.inicio ||
        b.fim - b.inicio - (a.fim - a.inicio) ||
        PRIORIDADE.indexOf(a.evento.tipo) - PRIORIDADE.indexOf(b.evento.tipo),
    );
    const ocupado: number[][] = [];
    for (const sg of segmentos) {
      let l = 0;
      while (
        ocupado[l]?.some((c) => c >= sg.inicio && c <= sg.fim)
      )
        l++;
      ocupado[l] = [
        ...(ocupado[l] ?? []),
        ...Array.from({ length: sg.fim - sg.inicio + 1 }, (_, k) => sg.inicio + k),
      ];
      sg.lane = l;
    }
    return { segmentos, lanes: ocupado.length };
  });

  return (
    <section
      className={
        embutido ? "space-y-4" : "mx-auto max-w-7xl space-y-4 px-4 py-6 sm:px-6"
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            role="group"
            aria-label="Navegação entre meses"
            className="flex divide-x divide-ufsj-gray/40 overflow-hidden rounded-full border border-ufsj-gray/40 bg-card text-xs"
          >
            <button
              type="button"
              onClick={() => mover(-1)}
              disabled={ano === ANO_MIN && mes === 0}
              className="px-3 py-1 transition hover:bg-ufsj-gray/10 disabled:opacity-30 disabled:hover:bg-transparent"
              aria-label="Mês anterior"
            >
              ←
            </button>
            <button
              type="button"
              onClick={irHoje}
              className="px-3 py-1 transition hover:bg-ufsj-gray/10"
            >
              Hoje
            </button>
            <button
              type="button"
              onClick={() => mover(1)}
              disabled={ano === ANO_MAX && mes === 11}
              className="px-3 py-1 transition hover:bg-ufsj-gray/10 disabled:opacity-30 disabled:hover:bg-transparent"
              aria-label="Próximo mês"
            >
              →
            </button>
          </div>
          <h3 className="text-xl font-semibold">
            {MESES[mes]} {ano}
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {PRIORIDADE.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => alternar(t)}
              aria-pressed={filtros.has(t)}
              className={`flex items-center gap-2 rounded-full border px-3 py-1 text-xs transition ${
                filtros.has(t)
                  ? "border-ufsj-gray/40 bg-card"
                  : "border-ufsj-gray/20 opacity-50"
              }`}
            >
              <span className={`h-2.5 w-2.5 rounded-full ${TIPOS_EVENTO[t].ponto}`} />
              {TIPOS_EVENTO[t].rotulo}
            </button>
          ))}
          <span
            aria-hidden
            className="mx-1 hidden h-5 w-px bg-ufsj-gray/30 sm:block"
          />
          <div
            role="group"
            aria-label="Modo de visualização"
            className="flex overflow-hidden rounded-full border border-ufsj-gray/40 text-xs"
          >
            {(
              [
                ["calendario", "Calendário"],
                ["agenda", "Agenda"],
              ] as const
            ).map(([v, rotulo]) => (
              <button
                key={v}
                type="button"
                onClick={() => setVisao(v)}
                aria-pressed={visao === v}
                className={`px-3 py-1 transition ${
                  visao === v
                    ? "bg-ufsj-red font-semibold text-white"
                    : "bg-card hover:bg-ufsj-gray/10"
                }`}
              >
                {rotulo}
              </button>
            ))}
          </div>
        </div>
      </div>

      {visao === "calendario" ? (
      <div className="overflow-x-auto">
        <div className="min-w-[56rem] rounded-lg border border-ufsj-gray/30 bg-card shadow-sm">
          <div className="grid grid-cols-7">
            {DIAS_SEMANA.map((d, c) => (
              <div
                key={d}
                className={`${c === 0 ? "rounded-tl-lg" : c === 6 ? "rounded-tr-lg" : ""} border-b border-ufsj-gray/30 bg-ufsj-gray/5 py-1.5 text-center text-xs font-semibold text-ufsj-gray`}
              >
                {d}
              </div>
            ))}
          </div>
          {semanas.map(({ segmentos, lanes }, w) => {
            const dias = celulas.slice(w * 7, w * 7 + 7);
            const aberta = expandido === w;
            const lanesVisiveis = aberta ? lanes : Math.min(lanes, MAX_LANES);
            const ocultosPorCol = Array<number>(7).fill(0);
            for (const sg of segmentos)
              if (sg.lane >= lanesVisiveis)
                for (let c = sg.inicio; c <= sg.fim; c++) ocultosPorCol[c]++;
            const temOcultos = ocultosPorCol.some((n) => n > 0);
            const linhaExtra = temOcultos || (aberta && lanes > MAX_LANES);
            return (
              <div
                key={w}
                className="grid min-h-28"
                style={{
                  gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
                  gridTemplateRows: `1.75rem repeat(${lanesVisiveis}, auto)${
                    linhaExtra ? " auto" : ""
                  } minmax(0.25rem, 1fr)`,
                }}
              >
                {dias.map((dia, c) => (
                  <div
                    key={`f${c}`}
                    style={{ gridColumn: c + 1, gridRow: "1 / -1" }}
                    className={`border-b border-ufsj-gray/20 ${
                      c < 6 ? "border-r" : ""
                    } ${dia === null || c === 0 ? "bg-ufsj-gray/5" : ""}`}
                  />
                ))}
                {dias.map((dia, c) => {
                  if (dia === null) return null;
                  const data = iso(ano, mes, dia);
                  return (
                    <div
                      key={`n${c}`}
                      style={{ gridColumn: c + 1, gridRow: 1 }}
                      className="relative z-10 flex items-start justify-end p-1"
                    >
                      <span
                        className={`flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs ${
                          data === hojeIso
                            ? "bg-ufsj-red font-bold text-white"
                            : "text-ufsj-gray"
                        }`}
                      >
                        {dia}
                      </span>
                    </div>
                  );
                })}
                {segmentos
                  .filter((sg) => sg.lane < lanesVisiveis)
                  .map((sg) => {
                    const chave = `${w}|${sg.id}`;
                    const aberto_ = balao === chave;
                    const e = sg.evento;
                    return (
                      <div
                        key={chave}
                        data-balao-area
                        style={{
                          gridColumn: `${sg.inicio + 1} / ${sg.fim + 2}`,
                          gridRow: sg.lane + 2,
                        }}
                        className={`relative py-px ${aberto_ ? "z-30" : "z-10"} ${
                          sg.antes ? "pl-0" : "pl-1"
                        } ${sg.depois ? "pr-0" : "pr-1"}`}
                      >
                        <button
                          type="button"
                          onClick={() => setBalao(aberto_ ? null : chave)}
                          aria-expanded={aberto_}
                          className={`block w-full px-1 py-0.5 text-left text-[11px] leading-tight hover:brightness-95 line-clamp-2 ${
                            TIPOS_EVENTO[e.tipo].fundo
                          } ${sg.antes ? "" : "rounded-l"} ${sg.depois ? "" : "rounded-r"}`}
                        >
                          {e.titulo}
                        </button>
                        {aberto_ && (
                          <div
                            role="dialog"
                            className={`absolute z-30 w-72 rounded-lg border border-ufsj-gray/30 bg-card p-3 text-sm shadow-xl ${
                              sg.inicio >= 4 ? "right-1" : "left-1"
                            } ${w >= semanas.length - 2 ? "bottom-full mb-1" : "top-full mt-1"}`}
                          >
                            <div className="mb-1 flex items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <span className="rounded bg-gray-200 px-1.5 py-0.5 text-[11px] font-semibold text-gray-800 dark:bg-neutral-800 dark:text-neutral-200">
                                  {intervaloCompleto(e)}
                                </span>
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                                    TIPOS_EVENTO[e.tipo].fundo
                                  }`}
                                >
                                  {TIPOS_EVENTO[e.tipo].rotulo}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setBalao(null)}
                                aria-label="Fechar"
                                className="text-ufsj-gray hover:text-foreground"
                              >
                                ✕
                              </button>
                            </div>
                            <p>{e.titulo}</p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                {linhaExtra &&
                  (aberta ? (
                    <div
                      style={{ gridColumn: "1 / -1", gridRow: lanesVisiveis + 2 }}
                      className="relative z-10 px-2 text-right"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandido(null)}
                        className="text-[11px] text-accent hover:underline"
                      >
                        recolher
                      </button>
                    </div>
                  ) : (
                    ocultosPorCol.map((n, c) =>
                      n > 0 ? (
                        <div
                          key={`m${c}`}
                          style={{ gridColumn: c + 1, gridRow: lanesVisiveis + 2 }}
                          className="relative z-10 px-1"
                        >
                          <button
                            type="button"
                            onClick={() => setExpandido(w)}
                            className="text-[11px] text-accent hover:underline"
                          >
                            +{n} mais
                          </button>
                        </div>
                      ) : null,
                    )
                  ))}
              </div>
            );
          })}
        </div>
      </div>

      ) : (
        <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="rounded-lg border border-ufsj-gray/30 bg-card p-4 shadow-sm">
            <div className="grid grid-cols-7 gap-1 text-center text-xs">
              {DIAS_SEMANA.map((d) => (
                <div key={d} className="py-1 font-semibold text-ufsj-gray">
                  {d}
                </div>
              ))}
              {celulas.map((dia, i) => {
                if (dia === null) return <div key={`v${i}`} />;
                const data = iso(ano, mes, dia);
                const doDia = eventosVisiveis.filter((e) => cobre(e, data));
                const tipos = new Set(doDia.map((e) => e.tipo));
                const principal = PRIORIDADE.find((t) => tipos.has(t));
                return (
                  <button
                    key={dia}
                    type="button"
                    onClick={() =>
                      setSelecionado(selecionado === data ? null : data)
                    }
                    className={`relative flex aspect-square flex-col items-center justify-center rounded text-sm transition hover:ring-2 hover:ring-ufsj-red/50 ${
                      principal === "feriado" || principal === "recesso"
                        ? TIPOS_EVENTO[principal].fundo
                        : i % 7 === 0
                          ? "text-ufsj-gray"
                          : ""
                    } ${selecionado === data ? "ring-2 ring-ufsj-red" : ""}`}
                  >
                    <span
                      className={
                        data === hojeIso
                          ? "flex h-7 min-w-7 items-center justify-center rounded-full bg-ufsj-red px-1 font-bold text-white"
                          : undefined
                      }
                    >
                      {dia}
                    </span>
                    {doDia.length > 0 && (
                      <span className="absolute bottom-1 flex gap-0.5">
                        {PRIORIDADE.filter((t) => tipos.has(t)).map((t) => (
                          <span
                            key={t}
                            className={`h-1.5 w-1.5 rounded-full ${TIPOS_EVENTO[t].ponto}`}
                          />
                        ))}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <h3 className="mb-2 border-b border-ufsj-gray/30 pb-1 font-bold">
              {selecionado
                ? `Eventos em ${formatarCompleta(selecionado)}`
                : `Eventos de ${MESES[mes]}`}
              {selecionado && (
                <button
                  type="button"
                  onClick={() => setSelecionado(null)}
                  className="ml-3 text-xs font-normal text-accent hover:underline"
                >
                  ver o mês todo
                </button>
              )}
            </h3>
            {listados.length === 0 && posHoje < 0 ? (
              <p className="text-sm text-ufsj-gray">Nenhum evento.</p>
            ) : (
              <ul className="max-h-[32rem] space-y-2 overflow-y-auto pr-1">
                {listados.map((e, k) => [
                  k === posHoje ? linhaHoje : null,
                  <li
                    key={`${e.inicio}-${k}`}
                    className={`rounded px-3 py-2 text-sm ${TIPOS_EVENTO[e.tipo].fundo}`}
                  >
                    <span className="font-semibold">{intervaloCompleto(e)}</span>{" "}
                    — {e.titulo}
                  </li>,
                ])}
                {posHoje === listados.length && linhaHoje}
              </ul>
            )}
          </div>
        </div>
      )}

      {!embutido && (
      <p className="text-xs text-ufsj-gray">
        Fonte: Calendários Acadêmicos da Graduação da UFSJ (PROEN) —{" "}
        {PDFS_CALENDARIO.map((p, i) => (
          <span key={p.ano}>
            {i > 0 && " · "}
            <a
              href={p.href}
              target="_blank"
              rel="noreferrer"
              className="text-accent hover:underline"
            >
              PDF {p.ano}
            </a>
          </span>
        ))}
        .
      </p>
      )}
    </section>
  );
}
