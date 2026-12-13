"use client";

import { useMemo, useState } from "react";
import { useBuscaUrl } from "@/components/use-busca-url";
import { BotaoOrdenacao, type Dir } from "@/components/ordenacao";
import { BuscaExpansivel } from "@/components/busca-expansivel";
import { ChipCoringa } from "@/components/chips-filtro";
import { FiltrosToggle } from "@/components/filtros-toggle";
import { RevisaoModal } from "@/app/planos-ensino/revisao-modal";
import type { LinhaPlano } from "@/app/planos-ensino/tabela-planos";

type Campo = "disciplina" | "docentes" | "atribuido" | "status";

function normalizar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/**
 * Tabela dos planos à espera de revisão (visão do colegiado): mesmo visual da
 * tabela de /planos-ensino, mas só com Disciplina, Docente(s) e Status, e sem
 * modos de edição. A linha inteira abre o modal de revisão, de onde o plano é
 * devolvido ao docente ou marcado como válido.
 */
export function TabelaRevisao({
  linhas,
  usuarioId,
  semestreRotulo,
  cursoNome,
  semPdf = false,
}: {
  /** Nome abreviado do curso, no título da tabela. */
  cursoNome: string;
  /** Colegiado: o modal de revisão não oferece nenhum acesso a PDF. */
  semPdf?: boolean;
  linhas: LinhaPlano[];
  /** Usuário logado: planos atribuídos a ele ganham fundo amarelo. */
  usuarioId: string;
  /** Semestre exibido (ex.: "2027/1") — aparece na barra de título. */
  semestreRotulo: string;
}) {
  const [campo, setCampo] = useState<Campo | null>(null);
  const [dir, setDir] = useState<Dir>("asc");
  // Filtro "Atribuídos a mim": só os planos em que o usuário logado é revisor.
  const [soMeus, setSoMeus] = useState(false);
  // Busca por nome de disciplina ou docente.
  const [busca, setBusca] = useBuscaUrl();
  // Plano aberto no modal de revisão (null = fechado).
  const [revisando, setRevisando] = useState<LinhaPlano | null>(null);

  // Clicar num campo já ativo inverte o sentido; num novo campo, assume A→Z.
  function ordenarPor(c: Campo) {
    if (c === campo) {
      setDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setCampo(c);
      setDir("asc");
    }
  }

  const visiveis = useMemo(() => {
    const meus = soMeus
      ? linhas.filter((o) => o.revisores.some((r) => r.usuarioId === usuarioId))
      : linhas;
    const termo = normalizar(busca.trim());
    const base = termo
      ? meus.filter((o) =>
          normalizar(`${o.componente} ${o.docentes.join(" ")}`).includes(termo),
        )
      : meus;
    if (!campo) return base;
    const sinal = dir === "asc" ? 1 : -1;
    const porDisciplina = (a: LinhaPlano, b: LinhaPlano) =>
      normalizar(a.componente).localeCompare(normalizar(b.componente), "pt-BR");
    return [...base].sort((a, b) => {
      if (campo === "docentes") {
        const da = normalizar(a.docentes.join(" · "));
        const dbn = normalizar(b.docentes.join(" · "));
        if (da !== dbn) return sinal * da.localeCompare(dbn, "pt-BR");
        return porDisciplina(a, b);
      }
      if (campo === "atribuido") {
        const ra = normalizar(a.revisores.map((r) => r.nome).join(" · "));
        const rb = normalizar(b.revisores.map((r) => r.nome).join(" · "));
        if (ra !== rb) return sinal * ra.localeCompare(rb, "pt-BR");
        return porDisciplina(a, b);
      }
      if (campo === "status") {
        if (a.statusOrdem !== b.statusOrdem)
          return sinal * (a.statusOrdem - b.statusOrdem);
        return porDisciplina(a, b);
      }
      return sinal * porDisciplina(a, b);
    });
  }, [linhas, campo, dir, soMeus, usuarioId, busca]);

  return (
    <>
      <div className="overflow-x-auto rounded-lg border border-ufsj-gray/30 bg-card shadow-sm">
        <table className="tabela-cards w-full text-sm">
          <thead>
            <FiltrosToggle
              tituloDestacado
              titulo={`Analisar Planos de Ensino · ${cursoNome} · ${semestreRotulo}`}
              colSpan={4}
              ativo={soMeus}
              aoFecharFiltros={() => setSoMeus(false)}
              buscaTitulo={
                <BuscaExpansivel
                  valor={busca}
                  onChange={setBusca}
                  rotulo="Buscar disciplina ou docente"
                  placeholder="Buscar por disciplina ou docente…"
                  larguraAberta="w-[min(18rem,calc(100vw-4rem))]"
                />
              }
            >
              <div className="space-y-1.5 text-center">
                <span className="block text-xs font-medium uppercase tracking-wide text-ufsj-gray">
                  Filtros - Atribuição
                </span>
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  <ChipCoringa ativo={!soMeus} onClick={() => setSoMeus(false)}>
                    Todos
                  </ChipCoringa>
                  <ChipCoringa ativo={soMeus} onClick={() => setSoMeus(true)}>
                    Atribuídos a mim
                  </ChipCoringa>
                </div>
              </div>
            </FiltrosToggle>
            <tr className="border-b border-ufsj-gray/20 text-left text-xs uppercase tracking-wide text-ufsj-gray">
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
                  ativo={campo === "docentes"}
                  dir={dir}
                  onClick={() => ordenarPor("docentes")}
                >
                  Docente(s)
                </BotaoOrdenacao>
              </th>
              <th className="px-4 py-3 text-center font-semibold">
                <BotaoOrdenacao
                  ativo={campo === "status"}
                  dir={dir}
                  onClick={() => ordenarPor("status")}
                >
                  Status
                </BotaoOrdenacao>
              </th>
              <th className="px-4 py-3 font-semibold col-desktop">
                <BotaoOrdenacao
                  ativo={campo === "atribuido"}
                  dir={dir}
                  onClick={() => ordenarPor("atribuido")}
                >
                  Atribuído a
                </BotaoOrdenacao>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ufsj-gray/15">
            {visiveis.map((o) => (
              <tr
                key={o.id}
                onClick={(e) => {
                  // Cliques em portais (modais) também borbulham pela árvore
                  // React; e controles da linha têm ação própria.
                  if (!e.currentTarget.contains(e.target as Node)) return;
                  if (
                    (e.target as HTMLElement).closest(
                      "button, a, input, label, form",
                    )
                  )
                    return;
                  setRevisando(o);
                }}
                className={`cursor-pointer select-none align-middle transition-colors ${
                  o.revisores.some((r) => r.usuarioId === usuarioId)
                    ? "bg-amber-500/15 hover:bg-amber-500/25"
                    : "hover:bg-titulo-tabela"
                }`}
              >
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => setRevisando(o)}
                    title="Abrir o plano de ensino submetido"
                    className="text-left font-medium text-accent hover:underline"
                  >
                    {o.componente}
                  </button>
                  <p className="text-xs text-ufsj-gray">
                    {o.periodo} período · PPC {o.curriculo}
                  </p>
                </td>
                <td data-label="Docente(s)" className="px-4 py-3">{o.docentes.join(" · ")}</td>
                <td data-label="Status" className="px-4 py-3 text-center">
                  <span
                    className={`inline-flex flex-col items-center rounded-2xl px-3 py-1 text-center text-xs font-medium leading-tight ${o.statusCls}`}
                  >
                    {o.statusTexto}
                    {o.statusDetalhe && (
                      <span className="text-[10px] font-normal opacity-80">
                        {o.statusDetalhe}
                      </span>
                    )}
                  </span>
                </td>
                <td data-label="Atribuído a" className="px-4 py-3">
                  {o.revisores.length > 0 ? (
                    o.revisores.map((r) => r.nome).join(" · ")
                  ) : (
                    <span className="text-ufsj-gray">—</span>
                  )}
                </td>
              </tr>
            ))}
            {visiveis.length === 0 && (
              <tr>
                <td
                  colSpan={4}
                  className="px-4 py-6 text-center text-ufsj-gray"
                >
                  {soMeus
                    ? "Nenhum plano de ensino atribuído a você neste semestre."
                    : "Nenhum plano de ensino aguardando análise neste semestre."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {revisando && (
        <RevisaoModal
          assinadoEm={null}
          semPdf={semPdf}
          ofertaId={revisando.id}
          componente={revisando.componente}
          docentes={revisando.docentes}
          status={revisando.status}
          banner={revisando.statusBanner}
          bannerCls={revisando.statusBannerCls}
          onClose={() => setRevisando(null)}
        />
      )}
    </>
  );
}
