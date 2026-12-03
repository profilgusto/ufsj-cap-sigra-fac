"use client";

import { useState, useTransition } from "react";
import { aceitarCadastro, rejeitarCadastro } from "./actions";
import { classesBotao } from "@/components/botao";

export type SolicitacaoCadastroItem = {
  id: string;
  nome: string;
  email: string;
  /** Nome do curso; null = SIGRA. */
  curso: string | null;
  papel: "coordenacao" | "colegiado" | "sigra";
  criadoEm: string;
};

/** Pedidos de conta feitos no portal público, aguardando decisão do admin. */
export function SolicitacoesCadastro({
  solicitacoes,
}: {
  solicitacoes: SolicitacaoCadastroItem[];
}) {
  const [pendente, iniciar] = useTransition();
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  // Sem pedidos pendentes, o painel nem aparece. (A mensagem de erro de uma
  // decisão some junto quando o último pedido é resolvido: a lista recarrega.)
  if (solicitacoes.length === 0) return null;

  function decidir(id: string, acao: typeof aceitarCadastro) {
    setErro(null);
    setOcupado(id);
    iniciar(async () => {
      const r = await acao(id);
      if (r?.error) setErro(r.error);
      setOcupado(null);
    });
  }

  return (
    <div className="rounded-lg border border-ufsj-gray/30 bg-card shadow-sm">
      <div className="border-b border-ufsj-gray/20 px-4 py-3">
        <h2 className="text-sm font-bold">
          Solicitações de cadastro
          <span className="ml-2 rounded-full bg-ufsj-red px-2 py-0.5 text-xs text-white">
            {solicitacoes.length}
          </span>
        </h2>
      </div>
      {erro && <p className="px-4 pt-3 text-sm text-accent">{erro}</p>}
      <ul className="divide-y divide-ufsj-gray/15">
        {solicitacoes.map((s) => (
          <li
            key={s.id}
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
          >
            <div className="min-w-0">
              <p className="font-medium">{s.nome}</p>
              <p className="text-ufsj-gray">
                {s.email} · {s.curso
                  ? `${s.papel === "colegiado" ? "Colegiado" : "Coordenação"} - ${s.curso}`
                  : "SIGRA"} ·{" "}
                {new Date(s.criadoEm).toLocaleString("pt-BR")}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={pendente}
                onClick={() => decidir(s.id, rejeitarCadastro)}
                className={classesBotao({ tom: "critico", tamanho: "sm" })}
              >
                {ocupado === s.id && pendente ? "…" : "Rejeitar"}
              </button>
              <button
                type="button"
                disabled={pendente}
                onClick={() => decidir(s.id, aceitarCadastro)}
                className={classesBotao({ tom: "confirmar", tamanho: "sm" })}
              >
                {ocupado === s.id && pendente ? "…" : "Aceitar"}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
