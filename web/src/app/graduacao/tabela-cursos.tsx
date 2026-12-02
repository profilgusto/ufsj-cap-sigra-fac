"use client";

import { Fragment, useMemo, useState } from "react";
import { Botao } from "@/components/botao";
import { BuscaExpansivel } from "@/components/busca-expansivel";
import { useEditMode } from "@/components/edit-mode";
import { umDentre, useEstadoPersistido } from "@/components/estado-persistido";
import { BotaoOrdenacao, DIRECOES, type Dir } from "@/components/ordenacao";
import { CursoForm, type CursoDados } from "./curso-form";

/** Minúsculas e sem acentos, para a busca ignorar caixa e diacríticos. */
function normalizar(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

const CAMPOS = ["nome", "sigla"] as const;
type Campo = (typeof CAMPOS)[number];

export function TabelaCursos({
  cursos,
}: {
  cursos: (CursoDados & {
    /** Anos dos PPCs cadastrados do curso, do mais recente ao mais antigo. */
    ppcs: number[];
  })[];
}) {
  const { enabled: modoEdicao } = useEditMode();
  // Curso com o formulário de edição aberto abaixo da linha (só no modo edição).
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const editando = modoEdicao ? editandoId : null;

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

  const [busca, setBusca] = useState("");

  const ordenados = useMemo(() => {
    const sinal = dir === "asc" ? 1 : -1;
    const termo = normalizar(busca.trim());
    const filtrados = termo
      ? cursos.filter((c) =>
          normalizar(
            `${c.nome} ${c.sigla} ${c.ppcs.map((a) => `PPC${a}`).join(" ")} ${c.nomeCoordenadoria} ${c.emailCoordenacao ?? ""} ${c.nomeCoordenador ?? ""}`,
          ).includes(termo),
        )
      : cursos;
    return [...filtrados].sort(
      (a, b) => sinal * a[campo].localeCompare(b[campo], "pt-BR"),
    );
  }, [cursos, campo, dir, busca]);

  const colunas = modoEdicao ? 9 : 8;

  return (
    <div className="overflow-x-auto rounded-lg border border-ufsj-gray/30 bg-card shadow-sm">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-ufsj-gray/20 text-left text-xs uppercase tracking-wide text-ufsj-gray">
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
            <th className="px-4 py-3 font-semibold">PPC</th>
            <th className="px-4 py-3 font-semibold">Coordenadoria</th>
            <th className="px-4 py-3 font-semibold">Email da coordenação</th>
            <th className="px-4 py-3 font-semibold">Coordenador(a)</th>
            <th className="px-4 py-3 font-semibold">Situação</th>
            {modoEdicao && <th className="w-24 px-2" />}
            {/* Lupa à direita; ao expandir cresce para a esquerda, por cima
                do cabeçalho, sem alterar a largura das colunas. */}
            <th className="relative w-12 px-2">
              <div className="absolute right-2 top-1/2 z-10 -translate-y-1/2 rounded-md bg-card">
                <BuscaExpansivel
                  valor={busca}
                  onChange={setBusca}
                  rotulo="Buscar curso"
                  placeholder="Buscar por curso, sigla, PPC, coordenadoria ou e-mail…"
                  larguraAberta="w-96"
                />
              </div>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ufsj-gray/15">
          {ordenados.map((c) => (
            <Fragment key={c.id}>
              <tr className={`align-top ${c.ativo ? "" : "opacity-60"}`}>
                <td className="px-4 py-3 font-medium">{c.nome}</td>
                <td className="px-4 py-3 text-ufsj-gray">{c.sigla}</td>
                <td className="px-4 py-3">
                  {c.ppcs.length === 0 ? (
                    <span className="text-ufsj-gray/70">—</span>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {c.ppcs.map((ano) => (
                        <span
                          key={ano}
                          className="rounded-full border border-ufsj-gray/40 px-2.5 py-0.5 text-xs text-ufsj-gray"
                        >
                          PPC{ano}
                        </span>
                      ))}
                    </div>
                  )}
                </td>
                <td className="px-4 py-3 text-ufsj-gray">
                  {c.nomeCoordenadoria}
                </td>
                <td className="px-4 py-3 text-ufsj-gray">
                  {c.emailCoordenacao ?? "—"}
                </td>
                <td className="px-4 py-3 text-ufsj-gray">
                  {c.nomeCoordenador ?? "—"}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      c.ativo
                        ? "bg-green-100 text-green-800"
                        : "bg-ufsj-gray/15 text-ufsj-gray"
                    }`}
                  >
                    {c.ativo ? "ativo" : "inativo"}
                  </span>
                </td>
                {modoEdicao && (
                  <td className="px-2 py-2 text-right">
                    <Botao
                      tamanho="xs"
                      onClick={() =>
                        setEditandoId(editando === c.id ? null : c.id)
                      }
                    >
                      {editando === c.id ? "Fechar" : "Editar"}
                    </Botao>
                  </td>
                )}
                <td />
              </tr>
              {editando === c.id && (
                <tr>
                  <td colSpan={colunas} className="bg-ufsj-gray/5 px-4 py-4">
                    <CursoForm
                      curso={c}
                      embutido
                      onSalvo={() => setEditandoId(null)}
                    />
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
          {ordenados.length === 0 && (
            <tr>
              <td
                colSpan={colunas}
                className="px-4 py-6 text-center text-ufsj-gray"
              >
                {busca.trim()
                  ? `Nenhum curso encontrado para “${busca.trim()}”.`
                  : "Nenhum curso cadastrado."}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
