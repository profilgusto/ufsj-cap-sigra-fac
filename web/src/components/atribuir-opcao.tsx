"use client";

import { useId, useRef, useState, useTransition } from "react";
import { classesBotao } from "@/components/botao";

export type OpcaoAtribuicao = {
  id: string;
  nome: string;
  /** Complemento mostrado ao lado do nome na lista (ex.: o papel da pessoa). */
  detalhe?: string;
};

/** Minúsculas e sem acentos, para a busca ignorar caixa e diacríticos. */
function normalizar(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/**
 * Botão "+" que se expande, na horizontal, num campo de busca. Ao digitar, as
 * opções compatíveis aparecem abaixo; clicar numa (ou Enter na destacada)
 * dispara `onAtribuir`. Ao sair do campo (Tab ou clique fora), se restar
 * exatamente uma opção compatível, ela é atribuída automaticamente.
 *
 * É a base da atribuição de professores (/ofertas) e de revisores
 * (/planos-ensino).
 */
export function AtribuirOpcao({
  opcoes,
  jaAtribuidos,
  onAtribuir,
  placeholder = "Buscar…",
  rotuloBotao = "Atribuir",
}: {
  opcoes: OpcaoAtribuicao[];
  /** Ids já atribuídos (não aparecem nas opções). */
  jaAtribuidos: string[];
  onAtribuir: (id: string) => Promise<void> | void;
  placeholder?: string;
  /** Rótulo acessível do botão "+" e do campo de busca. */
  rotuloBotao?: string;
}) {
  const [aberto, setAberto] = useState(false);
  const [query, setQuery] = useState("");
  const [ativo, setAtivo] = useState(-1);
  const [pendente, iniciar] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const q = normalizar(query.trim());
  const compativeis = opcoes.filter(
    (p) => !jaAtribuidos.includes(p.id) && normalizar(p.nome).includes(q),
  );

  function fechar() {
    setAberto(false);
    setQuery("");
    setAtivo(-1);
  }

  function atribuir(id: string) {
    fechar();
    iniciar(async () => {
      await onAtribuir(id);
    });
  }

  return (
    <div
      className={`relative transition-[width] duration-200 ease-out ${
        aberto ? "w-64" : "w-8"
      }`}
    >
      {aberto ? (
        <>
          <input
            ref={inputRef}
            autoFocus
            value={query}
            disabled={pendente}
            placeholder={placeholder}
            autoComplete="off"
            role="combobox"
            aria-label={rotuloBotao}
            aria-expanded={compativeis.length > 0}
            aria-controls={listId}
            onChange={(e) => {
              setQuery(e.target.value);
              setAtivo(-1);
            }}
            onBlur={() => {
              // Tab ou clique fora: uma única opção possível é atribuída.
              if (q && compativeis.length === 1) atribuir(compativeis[0].id);
              else fechar();
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                fechar();
              } else if (compativeis.length === 0) {
                return;
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                setAtivo((i) => (i + 1) % compativeis.length);
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setAtivo((i) => (i <= 0 ? compativeis.length - 1 : i - 1));
              } else if (e.key === "Enter") {
                e.preventDefault();
                if (ativo >= 0) atribuir(compativeis[ativo].id);
                else if (compativeis.length === 1) atribuir(compativeis[0].id);
              }
            }}
            className="w-full rounded border border-ufsj-gray/40 bg-card px-2 py-1 text-xs outline-none focus:border-ufsj-red"
          />
          {compativeis.length > 0 && (
            <ul
              id={listId}
              role="listbox"
              className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded border border-ufsj-gray/40 bg-card shadow-lg"
            >
              {compativeis.map((p, i) => (
                <li key={p.id} role="option" aria-selected={i === ativo}>
                  <button
                    type="button"
                    // Fora da ordem do Tab, e onMouseDown antes do blur do campo.
                    tabIndex={-1}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      atribuir(p.id);
                    }}
                    className={`block w-full px-3 py-1.5 text-left text-xs ${
                      i === ativo ? "bg-ufsj-red/10" : "hover:bg-ufsj-gray/10"
                    }`}
                  >
                    {p.nome}
                    {p.detalhe && (
                      <span className="ml-1.5 text-ufsj-gray">
                        · {p.detalhe}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <button
          type="button"
          aria-label={rotuloBotao}
          title={rotuloBotao}
          disabled={pendente}
          onClick={() => setAberto(true)}
          className={`${classesBotao({ tamanho: "xs" })} w-8`}
        >
          +
        </button>
      )}
    </div>
  );
}
