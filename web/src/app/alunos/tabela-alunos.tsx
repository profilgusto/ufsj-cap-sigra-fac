"use client";

import { useMemo, useState, useTransition, type ReactNode } from "react";
import { useBuscaUrl } from "@/components/use-busca-url";
import { BuscaExpansivel } from "@/components/busca-expansivel";
import { Chip, ChipCoringa } from "@/components/chips-filtro";
import { FiltrosToggle } from "@/components/filtros-toggle";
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
  cursoNome,
  seletorCurso,
}: {
  alunos: Aluno[];
  /** Nome abreviado do curso, no título da tabela. */
  cursoNome: string;
  /** Seletor de curso, renderizado acima da tabela. */
  seletorCurso?: ReactNode;
}) {
  const editando = useEdicaoRegistros();
  const apagando = useApagarRegistros();
  const [paraApagar, setParaApagar] = useState<Aluno | null>(null);
  const [apagandoAgora, iniciarExclusao] = useTransition();
  // Sair do modo "Apagar" fecha o modal pendente.
  const alvoModal = apagando ? paraApagar : null;
  const [busca, setBusca] = useBuscaUrl();
  // Filtro por período de ingresso (exclusivo; null = todos; não persistido).
  const [ingressoSel, setIngressoSel] = useState<string | null>(null);
  const ingressos = useMemo(
    () =>
      [...new Set(alunos.map((a) => a.periodoIngresso).filter(Boolean))]
        .map(String)
        .sort((a, b) => b.localeCompare(a)),
    [alunos],
  );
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
      if (ingressoSel !== null && a.periodoIngresso !== ingressoSel) return false;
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
  }, [alunos, busca, campo, dir, ingressoSel]);

  let faixa = 0;

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        {seletorCurso}
      </div>

      {/* Na edição, o overflow é liberado para "Salvar"/"Descartar" não serem cortados. */}
      <div className={`${editando ? "" : "overflow-x-auto"} rounded-lg border border-ufsj-gray/30 bg-card shadow-sm`}>
        <table className="tabela-cards w-full text-sm">
          <thead>
            <FiltrosToggle
              tituloDestacado
              titulo={`Alunos · ${cursoNome}`}
              colSpan={4}
              ativo={ingressoSel !== null}
              aoFecharFiltros={() => setIngressoSel(null)}
              buscaTitulo={
                <BuscaExpansivel
                  valor={busca}
                  onChange={setBusca}
                  rotulo="Buscar aluno"
                  placeholder="Buscar por nome, matrícula ou e-mail…"
                  larguraAberta="w-[min(18rem,calc(100vw-4rem))]"
                />
              }
            >
              <div className="space-y-1.5 text-center">
                <span className="block text-xs font-medium uppercase tracking-wide text-ufsj-gray">
                  Filtros - Ingresso
                </span>
                <div className="flex flex-col items-center gap-2">
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    <ChipCoringa
                      ativo={ingressoSel === null}
                      onClick={() => setIngressoSel(null)}
                    >
                      Todos
                    </ChipCoringa>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {ingressos.map((i) => (
                      <Chip
                        key={i}
                        ativo={ingressoSel === i}
                        onClick={() => setIngressoSel(ingressoSel === i ? null : i)}
                      >
                        {i}
                      </Chip>
                    ))}
                  </div>
                </div>
              </div>
            </FiltrosToggle>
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
              <th className="px-4 py-3 font-semibold col-desktop">Matrícula</th>
              <th className="px-4 py-3 font-semibold">
                <BotaoOrdenacao
                  ativo={campo === "ingresso"}
                  dir={dir}
                  onClick={() => ordenarPor("ingresso")}
                >
                  Ingresso
                </BotaoOrdenacao>
              </th>
              <th className="px-4 py-3 font-semibold col-desktop">E-mail</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ufsj-gray/15">
            {filtrados.map((a, i) => {
              // Ordenada por ingresso, os blocos de períodos consecutivos
              // alternam entre dois tons de cinza próximos.
              if (i > 0 && a.periodoIngresso !== filtrados[i - 1].periodoIngresso)
                faixa += 1;
              return (
              <tr
                key={a.id}
                onClick={apagando ? () => setParaApagar(a) : undefined}
                className={`align-top ${
                  campo === "ingresso" && faixa % 2 === 1
                    ? "bg-ufsj-gray/10"
                    : ""
                } ${
                  apagando
                    ? "cursor-pointer hover:bg-ufsj-red/15"
                    : "hover:bg-titulo-tabela"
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
                <td data-label="Matrícula" className="px-4 py-3 font-mono text-xs text-ufsj-gray">
                  {editando ? (
                    <CelulaEditavel aluno={a} campo="matricula">
                      {a.matricula}
                    </CelulaEditavel>
                  ) : (
                    a.matricula
                  )}
                </td>
                <td data-label="Ingresso" className="px-4 py-3 whitespace-nowrap text-ufsj-gray">
                  {editando ? (
                    <CelulaEditavel aluno={a} campo="periodoIngresso">
                      {a.periodoIngresso || "—"}
                    </CelulaEditavel>
                  ) : (
                    a.periodoIngresso || "—"
                  )}
                </td>
                <td data-label="E-mail" className="px-4 py-3">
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
              </tr>
              );
            })}
            {filtrados.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-ufsj-gray">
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
