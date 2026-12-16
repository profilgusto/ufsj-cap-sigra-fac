import { GRUPOS_PLANO } from "@/lib/plano-status";

/**
 * Resumo dos planos do semestre: total e quantidade por grupo de etapa (as
 * famílias de cor dos chips), com uma barra segmentada no estilo do uso de
 * disco do macOS — cada trecho proporcional à fatia do grupo no total.
 */
export function EstatisticasPlanos({ ordens }: { ordens: number[] }) {
  const total = ordens.length;
  const grupos = GRUPOS_PLANO.map((g) => ({
    ...g,
    quantidade: ordens.filter((o) => (g.ordens as readonly number[]).includes(o))
      .length,
  }));

  return (
    <div className="rounded-lg border border-ufsj-gray/30 bg-card px-4 py-3 shadow-sm">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold text-ink">Panorama dos planos</h2>
        <span className="text-xs text-ufsj-gray">
          <strong className="text-sm font-semibold text-ink">{total}</strong>{" "}
          {total === 1 ? "plano" : "planos"} no semestre
        </span>
      </div>

      {/* Barra: os trechos somam 100% (todo plano cai em exatamente um grupo). */}
      <div
        role="img"
        aria-label={grupos
          .filter((g) => g.quantidade > 0)
          .map((g) => `${g.rotulo}: ${g.quantidade}`)
          .join("; ")}
        className="mt-2 flex h-2.5 w-full gap-px overflow-hidden rounded-full bg-ufsj-gray/15"
      >
        {grupos
          .filter((g) => g.quantidade > 0)
          .map((g) => (
            <div
              key={g.rotulo}
              className={g.barra}
              style={{ width: `${(g.quantidade / total) * 100}%` }}
              title={`${g.rotulo}: ${g.quantidade} de ${total}`}
            />
          ))}
      </div>

      <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ufsj-gray">
        {grupos.map((g) => (
          <li
            key={g.rotulo}
            className={`flex items-center gap-1.5 ${
              g.quantidade === 0 ? "opacity-50" : ""
            }`}
          >
            <span
              aria-hidden
              className={`h-2 w-2 shrink-0 rounded-full ${g.barra}`}
            />
            {g.rotulo}
            <strong className="font-semibold tabular-nums text-ink">
              {g.quantidade}
            </strong>
          </li>
        ))}
      </ul>
    </div>
  );
}
