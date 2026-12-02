"use client";

import { useId, useRef, useState, useTransition } from "react";
import { classesBotao } from "@/components/botao";
import { atribuirProfessor } from "./actions";

type ProfessorOpcao = { id: string; nome: string };

/** Minúsculas e sem acentos, para a busca ignorar caixa e diacríticos. */
function normalizar(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/**
 * Botão "+" que se expande, na horizontal, num campo de busca de professores.
 * Ao digitar, as opções compatíveis aparecem abaixo; clicar numa (ou Enter na
 * destacada) atribui o(a) docente. Ao sair do campo (Tab ou clique fora), se
 * restar exatamente uma opção compatível, ela é atribuída automaticamente.
 */
export function AtribuirProfessor({
  disciplinaId,
  semestreId,
  professores,
  jaAtribuidos,
}: {
  disciplinaId: string;
  /** Semestre exibido na página (a oferta é disciplina × semestre). */
  semestreId: string;
  professores: ProfessorOpcao[];
  /** Ids já atribuídos à disciplina (não aparecem nas opções). */
  jaAtribuidos: string[];
}) {
  const [aberto, setAberto] = useState(false);
  const [query, setQuery] = useState("");
  const [ativo, setAtivo] = useState(-1);
  const [pendente, iniciar] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const q = normalizar(query.trim());
  const opcoes = professores.filter(
    (p) => !jaAtribuidos.includes(p.id) && normalizar(p.nome).includes(q),
  );

  function fechar() {
    setAberto(false);
    setQuery("");
    setAtivo(-1);
  }

  function atribuir(professorId: string) {
    const dados = new FormData();
    dados.set("disciplinaId", disciplinaId);
    dados.set("semestreId", semestreId);
    dados.set("professorId", professorId);
    fechar();
    iniciar(async () => {
      await atribuirProfessor(dados);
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
            placeholder="Buscar professor…"
            autoComplete="off"
            role="combobox"
            aria-label="Buscar professor para atribuir"
            aria-expanded={opcoes.length > 0}
            aria-controls={listId}
            onChange={(e) => {
              setQuery(e.target.value);
              setAtivo(-1);
            }}
            onBlur={() => {
              // Tab ou clique fora: uma única opção possível é atribuída.
              if (q && opcoes.length === 1) atribuir(opcoes[0].id);
              else fechar();
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                fechar();
              } else if (opcoes.length === 0) {
                return;
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                setAtivo((i) => (i + 1) % opcoes.length);
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setAtivo((i) => (i <= 0 ? opcoes.length - 1 : i - 1));
              } else if (e.key === "Enter") {
                e.preventDefault();
                if (ativo >= 0) atribuir(opcoes[ativo].id);
                else if (opcoes.length === 1) atribuir(opcoes[0].id);
              }
            }}
            className="w-full rounded border border-ufsj-gray/40 bg-card px-2 py-1 text-xs outline-none focus:border-ufsj-red"
          />
          {opcoes.length > 0 && (
            <ul
              id={listId}
              role="listbox"
              className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded border border-ufsj-gray/40 bg-card shadow-lg"
            >
              {opcoes.map((p, i) => (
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
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <button
          type="button"
          aria-label="Atribuir professor"
          title="Atribuir professor"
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
