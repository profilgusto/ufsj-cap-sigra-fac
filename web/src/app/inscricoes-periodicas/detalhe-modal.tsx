"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { COR_STATUS, ROTULO_STATUS } from "@/lib/solicitacoes";
import { buscarSolicitacaoDetalhe, type SolicitacaoDetalhe } from "./actions";
import { BotaoCopiar } from "./botao-copiar";
import { DetalheConteudo } from "./detalhe-conteudo";
import type { ParecerFormHandle } from "./[id]/parecer-form";

const fmtData = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

/**
 * Modal de análise de uma solicitação: sobrepõe a tabela com um fundo
 * borrado em vez de navegar para `/inscricoes-periodicas/[id]`. Busca os
 * dados sob demanda via server action porque a tabela só tem as colunas
 * exibidas na listagem, não o registro completo.
 */
export function DetalheModal({
  id,
  onClose,
  onAutoSalvo,
}: {
  id: string;
  onClose: () => void;
  /** Chamado quando o rascunho foi salvo automaticamente ao fechar (só houve
   *  alteração pendente) — recebe o nome do discente para o aviso. */
  onAutoSalvo?: (nomeDiscente: string) => void;
}) {
  const [dados, setDados] = useState<SolicitacaoDetalhe | undefined>(
    undefined,
  );
  const parecerRef = useRef<ParecerFormHandle>(null);
  const fechandoRef = useRef(false);
  // Últimos dados carregados, acessados dentro de `fechar` sem entrar nas
  // dependências dele (que reinstalariam o listener de teclado a cada carga).
  const dadosRef = useRef<SolicitacaoDetalhe | undefined>(undefined);
  dadosRef.current = dados;

  const carregar = useCallback(() => {
    setDados(undefined);
    buscarSolicitacaoDetalhe(id).then(setDados);
  }, [id]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  // Fecha o modal salvando o parecer como rascunho se houver alterações
  // ainda não salvas — evita perder edições ao fechar sem clicar em "Salvar
  // rascunho" explicitamente.
  const fechar = useCallback(async () => {
    if (fechandoRef.current) return;
    fechandoRef.current = true;
    try {
      const salvou = await parecerRef.current?.salvarPendencias();
      if (salvou && dadosRef.current) {
        onAutoSalvo?.(dadosRef.current.solicitacao.nomeCompleto);
      }
    } finally {
      onClose();
    }
  }, [onClose, onAutoSalvo]);

  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      // Com a caixa de informações da disciplina aberta, o Esc é dela: fechar
      // as duas de uma vez tiraria o modal debaixo de quem só quis dispensar
      // a caixa.
      if (document.querySelector("[data-quick-info-caixa]")) return;
      if (e.key === "Escape") void fechar();
    }
    document.addEventListener("keydown", aoTeclar);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", aoTeclar);
      document.body.style.overflow = "";
    };
  }, [fechar]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ufsj-gray/40 px-4 py-8 backdrop-blur-sm"
      onClick={() => void fechar()}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-4xl rounded-lg bg-card shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 rounded-t-lg bg-ufsj-red px-6 py-4 text-ufsj-white">
          <div className="min-w-0">
            {dados ? (
              <>
                <h2 className="flex flex-wrap items-center gap-x-1.5 text-lg font-bold">
                  <span className="truncate">
                    {dados.solicitacao.nomeCompleto}
                  </span>
                  <BotaoCopiar
                    valor={dados.solicitacao.nomeCompleto}
                    rotulo="nome completo"
                  />
                  <span className="font-normal opacity-60">·</span>
                  <span>{dados.solicitacao.matricula}</span>
                  <BotaoCopiar
                    valor={dados.solicitacao.matricula}
                    rotulo="matrícula"
                  />
                  <span className="font-normal opacity-60">·</span>
                  <span className="font-normal">{dados.solicitacao.email}</span>
                  <BotaoCopiar
                    valor={dados.solicitacao.email}
                    rotulo="email"
                  />
                  <span className="font-normal opacity-60">·</span>
                  <span className="font-normal opacity-90">
                    {dados.semestre.ano}/{dados.semestre.numero}
                  </span>
                </h2>
                <p className="flex flex-wrap items-center gap-x-1.5 text-xs opacity-75">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${COR_STATUS[dados.solicitacao.status]}`}
                  >
                    {ROTULO_STATUS[dados.solicitacao.status]}
                  </span>
                  <span className="opacity-60">·</span>
                  <span>
                    Recebida em {fmtData.format(dados.solicitacao.criadoEm)}
                  </span>
                  <span className="opacity-60">·</span>
                  <span>{dados.solicitacao.protocolo}</span>
                </p>
              </>
            ) : (
              <h2 className="text-lg font-bold">Carregando…</h2>
            )}
          </div>
          <button
            type="button"
            onClick={() => void fechar()}
            aria-label="Fechar"
            className="flex-none text-2xl leading-none opacity-90 hover:opacity-100"
          >
            ×
          </button>
        </div>

        <div className="max-h-[75vh] space-y-6 overflow-y-auto p-6">
          {dados === undefined && (
            <p className="py-6 text-center text-ufsj-gray">Carregando…</p>
          )}
          {dados === null && (
            <p className="py-6 text-center text-accent">
              Solicitação não encontrada.
            </p>
          )}
          {dados && (
            <DetalheConteudo
              s={dados.solicitacao}
              anexos={dados.anexos}
              catalogoDisciplinas={dados.catalogoDisciplinas}
              onFechar={() => void fechar()}
              onConcluido={carregar}
              parecerRef={parecerRef}
            />
          )}
        </div>
      </div>
    </div>
  );
}
