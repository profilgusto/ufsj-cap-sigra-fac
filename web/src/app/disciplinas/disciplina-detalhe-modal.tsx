"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { buscarDisciplinaDetalhe } from "./actions";
import {
  DisciplinaDetalhe,
  type DisciplinaDetalheDados,
} from "./disciplina-detalhe";

/**
 * Detalhes completos de uma disciplina sobrepostos à tela atual (ementa,
 * objetivos, bibliografia, requisitos) — em vez de navegar para
 * `/disciplinas/[id]`, evitando perder o contexto da análise de uma
 * solicitação. Segue o padrão do popup de anexo: z-index alto, Esc na fase de
 * captura para fechar só a si mesmo.
 *
 * Clicar num requisito/equivalente troca a disciplina exibida no próprio modal,
 * empilhando a anterior para o botão "Voltar".
 */
export function DisciplinaDetalheModal({
  id: idInicial,
  onClose,
}: {
  id: string;
  onClose: () => void;
}) {
  const [id, setId] = useState(idInicial);
  const [pilha, setPilha] = useState<string[]>([]);
  const [dados, setDados] = useState<DisciplinaDetalheDados | null | undefined>(
    undefined,
  );
  // Sequência da requisição em voo: ao trocar de disciplina rápido, ignora a
  // resposta de uma busca anterior que chegue fora de ordem.
  const seq = useRef(0);

  const carregar = useCallback(() => {
    const atual = ++seq.current;
    setDados(undefined);
    buscarDisciplinaDetalhe(id).then((d) => {
      if (seq.current === atual) setDados(d);
    });
  }, [id]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const navegar = useCallback(
    (novo: string) => {
      if (novo === id) return;
      setPilha((p) => [...p, id]);
      setId(novo);
    },
    [id],
  );

  const voltar = useCallback(() => {
    setPilha((p) => {
      if (p.length === 0) return p;
      const copia = p.slice();
      setId(copia.pop()!);
      return copia;
    });
  }, []);

  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    }
    document.addEventListener("keydown", aoTeclar, true);
    return () => document.removeEventListener("keydown", aoTeclar, true);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-ufsj-gray/60 px-4 py-8 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-4xl rounded-lg bg-card shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 rounded-t-lg bg-ufsj-red px-6 py-4 text-ufsj-white">
          <div className="min-w-0">
            {pilha.length > 0 && (
              <button
                type="button"
                onClick={voltar}
                className="mb-1 inline-flex items-center gap-1 text-xs font-medium opacity-90 hover:opacity-100"
              >
                <svg
                  aria-hidden
                  viewBox="0 0 24 24"
                  className="h-3.5 w-3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M15 18l-6-6 6-6" />
                </svg>
                Voltar
              </button>
            )}
            <h2 className="truncate text-lg font-bold">
              {dados
                ? `Disciplina - ${dados.componenteCurricular} - PPC ${dados.curriculo}`
                : "Carregando…"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="flex-none text-2xl leading-none opacity-90 hover:opacity-100"
          >
            ×
          </button>
        </div>

        <div className="max-h-[75vh] overflow-y-auto p-6">
          {dados === undefined && (
            <p className="py-6 text-center text-ufsj-gray">Carregando…</p>
          )}
          {dados === null && (
            <p className="py-6 text-center text-accent">
              Disciplina não encontrada.
            </p>
          )}
          {dados && <DisciplinaDetalhe dados={dados} onNavegar={navegar} />}
        </div>
      </div>
    </div>
  );
}
