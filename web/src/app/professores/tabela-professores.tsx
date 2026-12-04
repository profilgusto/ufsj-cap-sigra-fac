"use client";

import { useMemo, useState, useTransition } from "react";
import { useBuscaUrl } from "@/components/use-busca-url";
import { ModalConfirmacao } from "@/components/modal-confirmacao";
import { removerProfessor } from "./actions";
import { umDentre, useEstadoPersistido } from "@/components/estado-persistido";
import { BotaoOrdenacao, DIRECOES, type Dir } from "@/components/ordenacao";
import { BuscaExpansivel } from "@/components/busca-expansivel";
import { CelulaEditavel } from "./celula-editavel";
import { useApagarRegistros, useEdicaoRegistros } from "./professores-acoes";

type Professor = {
  id: string;
  nome: string;
  departamento: string;
  email: string;
};

/** Minúsculas e sem acentos, para a busca ignorar caixa e diacríticos. */
function normalizar(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

const CAMPOS = ["nome", "departamento"] as const;
type Campo = (typeof CAMPOS)[number];

export function TabelaProfessores({
  professores,
  departamentos,
}: {
  professores: Professor[];
  /** Opções do campo de departamento na edição das linhas. */
  departamentos: string[];
}) {
  const editando = useEdicaoRegistros();
  const apagando = useApagarRegistros();
  const [paraApagar, setParaApagar] = useState<Professor | null>(null);
  const [apagandoAgora, iniciarExclusao] = useTransition();

  // Sair do modo "Apagar" fecha o modal pendente.
  const alvoModal = apagando ? paraApagar : null;
  // Ordenação guardada por página (ver estado-persistido).
  const [campo, setCampo] = useEstadoPersistido<Campo>(
    "fac:professores:lista:campo",
    "nome",
    umDentre(CAMPOS),
  );
  const [dir, setDir] = useEstadoPersistido<Dir>(
    "fac:professores:lista:dir",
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

  const [busca, setBusca] = useBuscaUrl();

  const ordenados = useMemo(() => {
    const sinal = dir === "asc" ? 1 : -1;
    const termo = normalizar(busca.trim());
    const filtrados = termo
      ? professores.filter((p) =>
          normalizar(`${p.nome} ${p.departamento} ${p.email}`).includes(termo),
        )
      : professores;
    return [...filtrados].sort((a, b) => {
      if (campo === "departamento") {
        const c = a.departamento.localeCompare(b.departamento, "pt-BR");
        if (c !== 0) return sinal * c;
      }
      return sinal * a.nome.localeCompare(b.nome, "pt-BR");
    });
  }, [professores, campo, dir, busca]);

  return (
    // Na edição de campos, o overflow é liberado para os botões "Salvar" /
    // "Descartar" e a lista de departamentos não serem cortados.
    <div className={`${editando ? "" : "overflow-x-auto"} rounded-lg border border-ufsj-gray/30 bg-card shadow-sm`}>
      <table className="tabela-cards w-full text-sm">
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
            <th className="px-4 py-3 font-semibold">
              <BotaoOrdenacao
                ativo={campo === "departamento"}
                dir={dir}
                onClick={() => ordenarPor("departamento")}
              >
                Departamento
              </BotaoOrdenacao>
            </th>
            <th className="px-4 py-3 font-semibold col-desktop">E-mail</th>
            {/* Lupa à direita; ao expandir cresce para a esquerda, por cima
                do cabeçalho, sem alterar a largura das colunas. */}
            <th className="relative w-12 px-2">
              <div className="absolute right-2 top-1/2 z-10 -translate-y-1/2 rounded-md bg-card">
                <BuscaExpansivel
                  valor={busca}
                  onChange={setBusca}
                  rotulo="Buscar professor"
                  placeholder="Buscar por nome, departamento ou e-mail…"
                  larguraAberta="w-[min(24rem,calc(100vw-4rem))]"
                />
              </div>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ufsj-gray/15">
          {ordenados.map((p) => (
            <tr
              key={p.id}
              onClick={apagando ? () => setParaApagar(p) : undefined}
              className={`align-top ${
                apagando ? "cursor-pointer hover:bg-ufsj-red/15" : ""
              }`}
            >
              <td className="px-4 py-3 font-medium">
                {editando ? (
                  <CelulaEditavel
                    professor={p}
                    campo="nome"
                    departamentos={departamentos}
                  />
                ) : (
                  p.nome
                )}
              </td>
              <td data-label="Departamento" className="px-4 py-3 text-ufsj-gray">
                {editando ? (
                  <CelulaEditavel
                    professor={p}
                    campo="departamento"
                    departamentos={departamentos}
                  />
                ) : (
                  p.departamento
                )}
              </td>
              <td data-label="E-mail" className="px-4 py-3 text-ufsj-gray">
                {editando ? (
                  <CelulaEditavel
                    professor={p}
                    campo="email"
                    departamentos={departamentos}
                  />
                ) : (
                  p.email
                )}
              </td>
            </tr>
          ))}
          {ordenados.length === 0 && (
            <tr>
              <td
                colSpan={4}
                className="px-4 py-6 text-center text-ufsj-gray"
              >
                {busca.trim()
                  ? `Nenhum professor encontrado para “${busca.trim()}”.`
                  : "Nenhum professor cadastrado."}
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
              await removerProfessor(alvoModal.id);
              setParaApagar(null);
            });
          }}
        >
          Esta ação não pode ser desfeita. As atribuições deste(a)
          professor(a) às disciplinas também serão removidas.
        </ModalConfirmacao>
      )}
    </div>
  );
}
