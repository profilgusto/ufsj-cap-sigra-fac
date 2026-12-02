"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

export type SemestreSeletorOpcao = {
  /** Valor de `?semestre=` (ex.: "2026-1"). */
  valor: string;
  rotulo: string;
  /** Semestre vigente (ativo) do curso. */
  vigente: boolean;
};

/**
 * Seletor do semestre cujos dados a página exibe: navega para
 * `?semestre=<ano>-<n>` preservando os demais query params (mesmo padrão do
 * SeletorCurso). Quem troca de curso perde o `?semestre=` — lá, ver
 * SeletorCurso — porque semestres pertencem a um curso.
 */
export function SeletorSemestre({
  semestres,
  valorAtivo,
}: {
  semestres: SemestreSeletorOpcao[];
  valorAtivo: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  if (semestres.length === 0) return null;

  function trocar(valor: string) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("semestre", valor);
    router.push(`${pathname}?${params.toString()}`);
  }

  return (
    <label className="flex items-center gap-2 text-sm text-ufsj-gray">
      <span>Semestre:</span>
      <select
        value={valorAtivo}
        onChange={(e) => trocar(e.target.value)}
        className="rounded border border-ufsj-gray/40 px-3 py-1.5 text-ink"
      >
        {semestres.map((s) => (
          <option key={s.valor} value={s.valor}>
            {s.rotulo}
            {s.vigente ? " (vigente)" : ""}
          </option>
        ))}
      </select>
    </label>
  );
}
