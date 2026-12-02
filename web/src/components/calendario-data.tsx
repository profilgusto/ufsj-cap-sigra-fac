"use client";

import { useState } from "react";

const MESES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];
const DIAS_SEMANA = ["D", "S", "T", "Q", "Q", "S", "S"];

/** Início do dia local, para comparar datas sem considerar o horário. */
function inicioDoDia(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Lê "DD/MM/AAAA"; null se malformada ou inexistente. */
export function lerDataBR(texto: string): Date | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto);
  if (!m) return null;
  const [dia, mes, ano] = [m[1], m[2], m[3]].map(Number);
  const d = new Date(ano, mes - 1, dia);
  return d.getFullYear() === ano && d.getMonth() === mes - 1 && d.getDate() === dia
    ? d
    : null;
}

export function formatarDataBR(d: Date) {
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getFullYear()}`;
}

/**
 * Calendário mensal em pt-BR (semana começando no domingo), sem dependências.
 * Dias anteriores a `minimo` ficam desabilitados.
 */
export function CalendarioData({
  valor,
  minimo,
  onEscolher,
}: {
  /** Data atualmente escolhida (também define o mês exibido inicialmente). */
  valor: Date | null;
  minimo?: Date;
  onEscolher: (data: Date) => void;
}) {
  const hoje = inicioDoDia(new Date());
  const base = valor ?? hoje;
  const [mes, setMes] = useState({ ano: base.getFullYear(), mes: base.getMonth() });

  const primeiro = new Date(mes.ano, mes.mes, 1);
  const diasNoMes = new Date(mes.ano, mes.mes + 1, 0).getDate();
  const celulas: (number | null)[] = [
    ...Array<null>(primeiro.getDay()).fill(null),
    ...Array.from({ length: diasNoMes }, (_, i) => i + 1),
  ];

  const limite = minimo ? inicioDoDia(minimo) : null;
  // Não permite navegar para meses inteiramente anteriores ao mínimo.
  const podeVoltar =
    !limite ||
    new Date(mes.ano, mes.mes, 0).getTime() >= limite.getTime();

  function navegar(delta: number) {
    const d = new Date(mes.ano, mes.mes + delta, 1);
    setMes({ ano: d.getFullYear(), mes: d.getMonth() });
  }

  return (
    <div
      role="dialog"
      aria-label="Escolher data"
      className="rounded-lg border border-ufsj-gray/30 bg-card p-2 shadow-lg"
    >
      <div className="mb-1 flex items-center justify-between">
        <button
          type="button"
          onClick={() => navegar(-1)}
          disabled={!podeVoltar}
          aria-label="Mês anterior"
          className="h-7 w-7 rounded text-ufsj-gray hover:bg-ufsj-gray/10 disabled:opacity-30"
        >
          ‹
        </button>
        <span className="text-sm font-medium capitalize text-ink">
          {MESES[mes.mes]} de {mes.ano}
        </span>
        <button
          type="button"
          onClick={() => navegar(1)}
          aria-label="Próximo mês"
          className="h-7 w-7 rounded text-ufsj-gray hover:bg-ufsj-gray/10"
        >
          ›
        </button>
      </div>
      <div className="grid grid-cols-7 text-center text-xs text-ufsj-gray">
        {DIAS_SEMANA.map((d, i) => (
          <span key={i} className="py-1">
            {d}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 text-center text-sm">
        {celulas.map((dia, i) => {
          if (dia === null) return <span key={`v${i}`} />;
          const data = new Date(mes.ano, mes.mes, dia);
          const desabilitado = limite !== null && data < limite;
          const escolhido = valor?.getTime() === data.getTime();
          const ehHoje = data.getTime() === hoje.getTime();
          return (
            <button
              key={dia}
              type="button"
              disabled={desabilitado}
              onClick={() => onEscolher(data)}
              aria-pressed={escolhido}
              className={`m-0.5 h-7 rounded ${
                escolhido
                  ? "bg-ufsj-red text-white"
                  : ehHoje
                    ? "border border-ufsj-red/60 text-ink hover:bg-ufsj-gray/10"
                    : "text-ink hover:bg-ufsj-gray/10"
              } disabled:cursor-not-allowed disabled:text-ufsj-gray/40 disabled:hover:bg-transparent`}
            >
              {dia}
            </button>
          );
        })}
      </div>
    </div>
  );
}
