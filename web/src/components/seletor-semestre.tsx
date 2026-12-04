"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { bloquearSePendente } from "@/components/guarda-alteracoes";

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
  parametro = "semestre",
  rotulo = "Semestre",
  desabilitado = false,
  motivoDesabilitado,
}: {
  semestres: SemestreSeletorOpcao[];
  valorAtivo: string;
  /** Query param que guarda a escolha (padrão `semestre`). */
  parametro?: string;
  rotulo?: string;
  /** Trava a troca (ex.: há alterações não salvas na página). */
  desabilitado?: boolean;
  motivoDesabilitado?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Memória do período: a escolha fica no localStorage e vale para todas as
  // páginas com seletor. Ao abrir uma página sem `?semestre=`, volta ao último
  // período escolhido (se existir entre as opções); com o parâmetro na URL,
  // ele é que manda e passa a ser o lembrado.
  const chave = `fac:${parametro}`;
  const temParametro = searchParams.has(parametro);
  const opcoes = semestres.map((s) => s.valor).join("|");
  useEffect(() => {
    try {
      if (temParametro) {
        window.localStorage.setItem(chave, valorAtivo);
        return;
      }
      const salvo = window.localStorage.getItem(chave);
      if (
        salvo &&
        salvo !== valorAtivo &&
        !desabilitado &&
        opcoes.split("|").includes(salvo)
      ) {
        const params = new URLSearchParams(searchParams.toString());
        params.set(parametro, salvo);
        router.replace(`${pathname}?${params.toString()}`, { scroll: false });
      }
    } catch {
      // Sem localStorage (modo privado): segue sem memória.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [temParametro, valorAtivo, opcoes, chave]);

  if (semestres.length === 0) return null;

  function trocar(valor: string) {
    if (bloquearSePendente()) return;
    const params = new URLSearchParams(searchParams.toString());
    params.set(parametro, valor);
    // Sem rolar: a página continua na posição em que a pessoa estava.
    router.push(`${pathname}?${params.toString()}`, { scroll: false });
  }

  return (
    <label className="flex w-full items-center gap-2 text-sm text-ufsj-gray sm:w-auto">
      <span>{rotulo}:</span>
      <select
        id="seletor-semestre"
        name="semestre"
        value={valorAtivo}
        disabled={desabilitado}
        title={desabilitado ? motivoDesabilitado : undefined}
        onChange={(e) => trocar(e.target.value)}
        className="min-w-0 flex-1 rounded border border-ufsj-gray/40 px-3 py-1.5 text-ink max-sm:min-h-10 sm:flex-none"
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
