"use client";

import { useMemo } from "react";
import { usePainelEdicao } from "@/components/painel-edicao";
import { umDentre, useEstadoPersistido } from "@/components/estado-persistido";
import { BotaoOrdenacao, DIRECOES, type Dir } from "@/components/ordenacao";
import { maiusculasPrimeiro } from "@/lib/texto";
import type { CursoDados } from "./curso-form";
import { CelulaCurso, CelulaPpc, ChipsPpc } from "./celulas-curso";

const CAMPOS = ["nome", "sigla"] as const;
type Campo = (typeof CAMPOS)[number];

export function TabelaCursos({
  cursos,
}: {
  cursos: (CursoDados & {
    /** Anos dos PPCs cadastrados do curso, do mais recente ao mais antigo. */
    ppcs: number[];
    /** Caminho do PDF de cada PPC (ano → arquivo em public/). */
    ppcArquivos: Record<number, string>;
  })[];
}) {
  // Campos editáveis só com o botão "Editar" da subbar ligado.
  const { editando: modoEdicao, modo } = usePainelEdicao();
  const editando = modoEdicao && modo === "edicao";

  // Ordenação guardada por página (ver estado-persistido).
  const [campo, setCampo] = useEstadoPersistido<Campo>(
    "fac:graduacao:cursos:campo",
    "nome",
    umDentre(CAMPOS),
  );
  const [dir, setDir] = useEstadoPersistido<Dir>(
    "fac:graduacao:cursos:dir",
    "asc",
    umDentre(DIRECOES),
  );

  // Clicar num campo já ativo inverte o sentido; num novo campo, começa A→Z.
  function ordenarPor(c: Campo) {
    if (c === campo) {
      setDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setCampo(c);
      setDir("asc");
    }
  }

  const ordenados = useMemo(() => {
    const sinal = dir === "asc" ? 1 : -1;
    return [...cursos].sort(
      (a, b) => sinal * a[campo].localeCompare(b[campo], "pt-BR"),
    );
  }, [cursos, campo, dir]);

  return (
    // Na edição de campos, o overflow é liberado para os botões "Salvar" /
    // "Descartar" não serem cortados.
    <div className={`${editando ? "" : "overflow-x-auto"} rounded-lg border border-ufsj-gray/30 bg-card shadow-sm`}>
      <table className="tabela-cards w-full text-sm">
        <thead>
          <tr className="border-b border-ufsj-gray/20 text-left text-xs text-ufsj-gray">
            <th className="px-4 py-3 font-semibold">
              <BotaoOrdenacao
                ativo={campo === "nome"}
                dir={dir}
                onClick={() => ordenarPor("nome")}
              >
                Curso
              </BotaoOrdenacao>
            </th>
            <th className="px-4 py-3 font-semibold">
              <BotaoOrdenacao
                ativo={campo === "sigla"}
                dir={dir}
                onClick={() => ordenarPor("sigla")}
              >
                Sigla
              </BotaoOrdenacao>
            </th>
            <th className="px-4 py-3 font-semibold col-desktop">PPC</th>
            <th className="px-4 py-3 font-semibold col-desktop">Coordenadoria</th>
            <th className="px-4 py-3 font-semibold col-desktop">E-mail da coordenação</th>
            <th className="px-4 py-3 font-semibold col-desktop">Coordenador(a)</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ufsj-gray/15">
          {ordenados.map((c) => (
            <tr key={c.id} className={`align-top ${c.ativo ? "" : "opacity-60"}`}>
              <td className="px-4 py-3 font-medium">
                {editando ? <CelulaCurso curso={c} campo="nome" /> : c.nome}
              </td>
              <td data-label="Sigla" className="px-4 py-3 text-ufsj-gray">
                {editando ? <CelulaCurso curso={c} campo="sigla" /> : c.sigla}
              </td>
              <td data-label="PPC" className="px-4 py-3">
                {editando ? (
                  <CelulaPpc curso={c} ppcs={c.ppcs} />
                ) : (
                  <ChipsPpc ppcs={c.ppcs} arquivos={c.ppcArquivos} />
                )}
              </td>
              <td data-label="Coordenadoria" className="px-4 py-3 text-ufsj-gray">
                {editando ? (
                  <CelulaCurso curso={c} campo="nomeCoordenadoria" />
                ) : (
                  maiusculasPrimeiro(c.nomeCoordenadoria)
                )}
              </td>
              <td data-label="E-mail" className="px-4 py-3 text-ufsj-gray">
                {editando ? (
                  <CelulaCurso curso={c} campo="emailCoordenacao" />
                ) : (
                  (c.emailCoordenacao ?? "—")
                )}
              </td>
              <td data-label="Coordenador(a)" className="px-4 py-3 text-ufsj-gray">
                {c.nomeCoordenador ? maiusculasPrimeiro(c.nomeCoordenador) : "—"}
              </td>
            </tr>
          ))}
          {ordenados.length === 0 && (
            <tr>
              <td
                colSpan={6}
                className="px-4 py-6 text-center text-ufsj-gray"
              >
                Nenhum curso cadastrado.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
