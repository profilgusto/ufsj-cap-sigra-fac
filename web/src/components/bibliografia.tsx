import type { ReferenciaBibliografica } from "@/db/schema";

/** Renderiza referências preservando a marcação do PPC (negrito/itálico). */
export function Bibliografia({ refs }: { refs: ReferenciaBibliografica[] }) {
  return (
    <ol className="list-decimal space-y-1 pl-6">
      {[...refs]
        .sort((a, b) => a.ordem - b.ordem)
        .map((ref) => (
          <li key={ref.ordem}>
            {ref.segmentos.map((s, i) => {
              let node: React.ReactNode = s.texto;
              if (s.bold) node = <strong>{node}</strong>;
              if (s.italic) node = <em>{node}</em>;
              return <span key={i}>{node}</span>;
            })}
          </li>
        ))}
    </ol>
  );
}
