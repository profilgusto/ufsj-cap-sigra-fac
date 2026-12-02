"use client";

import { useMemo, useState, useTransition, type ReactNode } from "react";
import { BuscaExpansivel } from "@/components/busca-expansivel";
import { ModalConfirmacao } from "@/components/modal-confirmacao";
import { removerAluno } from "./actions";
import { useApagarRegistros, useEdicaoRegistros } from "./alunos-acoes";
import { CelulaEditavel } from "./celula-editavel";
import type { aluno } from "@/db/schema";
import { BotaoOrdenacao, type Dir } from "@/components/ordenacao";

type Aluno = typeof aluno.$inferSelect;

type Campo = "nome" | "ingresso";

/** Busca insensível a acentos e caixa (nome, matrícula, e-mail). */
function normalizar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

export function TabelaAlunos({
  alunos,
  periodos,
  seletorCurso,
}: {
  alunos: Aluno[];
  periodos: string[];
  /** Seletor de curso, renderizado na mesma linha do filtro de ingresso. */
  seletorCurso?: ReactNode;
}) {
  const editando = useEdicaoRegistros();
  const apagando = useApagarRegistros();
  const [paraApagar, setParaApagar] = useState<Aluno | null>(null);
  const [apagandoAgora, iniciarExclusao] = useTransition();
  // Sair do modo "Apagar" fecha o modal pendente.
  const alvoModal = apagando ? paraApagar : null;
  const [busca, setBusca] = useState("");
  const [periodo, setPeriodo] = useState("");
  const [campo, setCampo] = useState<Campo>("nome");
  const [dir, setDir] = useState<Dir>("asc");

  // Clicar num campo já ativo inverte o sentido; num novo campo, assume o
  // sentido padrão (nome A→Z, ingresso mais recente primeiro).
  function ordenarPor(c: Campo) {
    if (c === campo) {
      setDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setCampo(c);
      setDir(c === "ingresso" ? "desc" : "asc");
    }
  }

  const filtrados = useMemo(() => {
    const q = normalizar(busca.trim());
    const lista = alunos.filter((a) => {
      if (periodo && a.periodoIngresso !== periodo) return false;
      if (!q) return true;
      return [a.nome, a.matricula, a.email]
        .filter(Boolean)
        .some((campo) => normalizar(campo as string).includes(q));
    });

    const porNome = (a: Aluno, b: Aluno) =>
      normalizar(a.nome).localeCompare(normalizar(b.nome), "pt-BR");

    const sinal = dir === "asc" ? 1 : -1;

    return lista.sort((a, b) => {
      if (campo === "ingresso") {
        const ia = a.periodoIngresso || "";
        const ib = b.periodoIngresso || "";
        // Desempate sempre alfabético (A→Z).
        if (ia !== ib) return sinal * ia.localeCompare(ib);
        return porNome(a, b);
      }
      return sinal * porNome(a, b);
    });
  }, [alunos, busca, periodo, campo, dir]);

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        {seletorCurso}
        <label className="flex items-center gap-2 text-sm text-ufsj-gray">
          Ingresso
          <select
            value={periodo}
            onChange={(e) => setPeriodo(e.target.value)}
            className="rounded border border-ufsj-gray/40 bg-card px-2 py-2 text-sm outline-none focus:border-ufsj-red"
          >
            <option value="">Todos</option>
            {periodos.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Na edição, o overflow é liberado para "Salvar"/"Descartar" não serem cortados. */}
      <div className={`${editando ? "" : "overflow-x-auto"} rounded-lg border border-ufsj-gray/30 bg-card shadow-sm`}>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-ufsj-gray/20 text-left text-xs uppercase tracking-wide text-ufsj-gray">
              <th className="px-4 py-3 font-semibold">
                <BotaoOrdenacao
                  ativo={campo === "nome"}
                  dir={dir}
                  onClick={() => ordenarPor("nome")}
                >
                  Nome
                </BotaoOrdenacao>
              </th>
              <th className="px-4 py-3 font-semibold">Matrícula</th>
              <th className="px-4 py-3 font-semibold">
                <BotaoOrdenacao
                  ativo={campo === "ingresso"}
                  dir={dir}
                  onClick={() => ordenarPor("ingresso")}
                >
                  Ingresso
                </BotaoOrdenacao>
              </th>
              <th className="px-4 py-3 font-semibold">E-mail</th>
              {/* Lupa à direita; ao expandir cresce para a esquerda, por cima
                  do cabeçalho, sem alterar a largura das colunas. */}
              <th className="relative w-12 px-2">
                <div className="absolute right-2 top-1/2 z-10 -translate-y-1/2 rounded-md bg-card">
                  <BuscaExpansivel
                    valor={busca}
                    onChange={setBusca}
                    rotulo="Buscar aluno"
                    placeholder="Buscar por nome, matrícula ou e-mail…"
                    larguraAberta="w-96"
                  />
                </div>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ufsj-gray/15">
            {filtrados.map((a) => (
              <tr
                key={a.id}
                onClick={apagando ? () => setParaApagar(a) : undefined}
                className={`align-top ${
                  apagando ? "cursor-pointer hover:bg-ufsj-red/15" : ""
                }`}
              >
                <td className="px-4 py-3 font-medium">
                  {editando ? (
                    <CelulaEditavel aluno={a} campo="nome">
                      {a.nome}
                    </CelulaEditavel>
                  ) : (
                    a.nome
                  )}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-ufsj-gray">
                  {editando ? (
                    <CelulaEditavel aluno={a} campo="matricula">
                      {a.matricula}
                    </CelulaEditavel>
                  ) : (
                    a.matricula
                  )}
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-ufsj-gray">
                  {editando ? (
                    <CelulaEditavel aluno={a} campo="periodoIngresso">
                      {a.periodoIngresso || "—"}
                    </CelulaEditavel>
                  ) : (
                    a.periodoIngresso || "—"
                  )}
                </td>
                <td className="px-4 py-3">
                  {editando ? (
                    <CelulaEditavel aluno={a} campo="email">
                      {a.email || <span className="text-ufsj-gray/70">—</span>}
                    </CelulaEditavel>
                  ) : a.email ? (
                    <a
                      href={`mailto:${a.email}`}
                      className="text-accent hover:underline"
                    >
                      {a.email}
                    </a>
                  ) : (
                    <span className="text-ufsj-gray/70">—</span>
                  )}
                </td>
                <td />
              </tr>
            ))}
            {filtrados.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-ufsj-gray">
                  Nenhum aluno encontrado.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {alvoModal && (
          <ModalConfirmacao
            titulo={`Deseja mesmo deletar o registro de ${alvoModal.nome}?`}
            rotuloConfirmar={apagandoAgora ? "Deletando…" : "Deletar"}
            onCancelar={() => setParaApagar(null)}
            onConfirmar={() => {
              if (apagandoAgora) return;
              iniciarExclusao(async () => {
                await removerAluno(alvoModal.id);
                setParaApagar(null);
              });
            }}
          >
            Esta ação não pode ser desfeita. Se o aluno ainda tiver vínculo no
            SIGAA, ele voltará na próxima atualização da lista (PDF).
          </ModalConfirmacao>
        )}
      </div>
    </>
  );
}
