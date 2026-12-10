"use client";

import { comBasePath } from "@/lib/base-path";
import { useState, useTransition } from "react";
import { Botao } from "@/components/botao";
import { BotoesEdicaoFlutuantes } from "@/components/botoes-edicao-flutuantes";
import { useEdicaoUnica } from "@/components/edicao-unica";
import { ModalConfirmacao } from "@/components/modal-confirmacao";
import { maiusculasPrimeiro } from "@/lib/texto";
import {
  adicionarPpc,
  atualizarCampoCurso,
  removerPpc,
  type CampoCurso,
} from "./cursos-actions";

export type CursoEditavel = {
  id: string;
  nome: string;
  sigla: string;
  nomeCoordenadoria: string;
  emailCoordenacao: string | null;
};

const INPUT =
  "w-full rounded border border-ufsj-gray/40 bg-card px-2 py-1 text-sm text-ink outline-none focus:border-ufsj-red";

/** Valor exibido de um campo (a coordenadoria, gravada em caixa alta, vai com iniciais). */
function valorExibido(curso: CursoEditavel, campo: CampoCurso): string {
  if (campo === "nomeCoordenadoria") return maiusculasPrimeiro(curso.nomeCoordenadoria);
  if (campo === "emailCoordenacao") return curso.emailCoordenacao ?? "";
  return curso[campo];
}

/**
 * Campo de texto de um curso na tabela, no modo "Editar": ao clicar vira um
 * campo editável com "Salvar" e "Descartar" suspensos. Um campo por vez.
 */
export function CelulaCurso({
  curso,
  campo,
}: {
  curso: CursoEditavel;
  campo: CampoCurso;
}) {
  const atual = valorExibido(curso, campo);
  const { ativo: editando, abrir: abrirUnico, fechar } = useEdicaoUnica(
    `curso:${curso.id}:${campo}`,
  );
  const [valor, setValor] = useState(atual);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  function abrir() {
    setValor(atual);
    setErro(null);
    abrirUnico();
  }

  function descartar() {
    fechar();
    setErro(null);
  }

  const podeSalvar = valor.trim() !== atual;

  function salvar() {
    if (!podeSalvar || pendente) return;
    setErro(null);
    iniciar(async () => {
      const r = await atualizarCampoCurso(curso.id, campo, valor);
      if (r.error) setErro(r.error);
      else fechar();
    });
  }

  if (!editando) {
    return (
      <div
        role="button"
        tabIndex={0}
        title="Clique para editar"
        onClick={abrir}
        onKeyDown={(e) => {
          if (e.key === "Enter") abrir();
        }}
        className="-mx-2 min-h-6 cursor-text rounded px-2 py-0.5 hover:bg-ufsj-gray/10"
      >
        {atual || "—"}
      </div>
    );
  }

  return (
    <div className="relative">
      <input
        autoFocus
        value={valor}
        type={campo === "emailCoordenacao" ? "email" : "text"}
        aria-label={campo}
        className={INPUT}
        onChange={(e) => setValor(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            salvar();
          } else if (e.key === "Escape") descartar();
        }}
      />
      {erro && (
        <p role="alert" className="mt-1 text-xs text-accent">
          {erro}
        </p>
      )}
      <BotoesEdicaoFlutuantes>
        <Botao
          tom="confirmar-hover"
          tamanho="xs"
          onClick={salvar}
          disabled={!podeSalvar || pendente}
        >
          {pendente ? "Salvando…" : "Salvar"}
        </Botao>
        <Botao tom="critico-hover" tamanho="xs" onClick={descartar} disabled={pendente}>
          Descartar
        </Botao>
      </BotoesEdicaoFlutuantes>
    </div>
  );
}

const CHIP_PPC =
  "inline-flex items-center gap-1 rounded-full border border-ufsj-gray/40 dark:border-ufsj-gray/60 px-2.5 py-0.5 text-xs text-ufsj-gray";

/** Chips de PPC de um curso (somente leitura). */
export function ChipsPpc({
  ppcs,
  arquivos = {},
}: {
  ppcs: number[];
  arquivos?: Record<number, string>;
}) {
  if (ppcs.length === 0) return <span className="text-ufsj-gray/70">—</span>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {ppcs.map((ano) =>
        arquivos[ano] ? (
          <a
            key={ano}
            href={comBasePath(
              "/" + arquivos[ano].split("/").map(encodeURIComponent).join("/"),
            )}
            target="_blank"
            rel="noopener noreferrer"
            title={`Abrir o PDF do PPC${ano}`}
            className={`${CHIP_PPC} hover:border-ufsj-gray hover:underline`}
          >
            PPC{ano} ↗
          </a>
        ) : (
          <span key={ano} className={CHIP_PPC}>
            PPC{ano}
          </span>
        ),
      )}
    </div>
  );
}

/**
 * PPCs de um curso no modo "Editar": cada chip ganha um × (remove, com
 * confirmação — só vale para PPC sem disciplinas) e há um "+" para cadastrar
 * um PPC novo pelo ano.
 */
export function CelulaPpc({ curso, ppcs }: { curso: CursoEditavel; ppcs: number[] }) {
  const { ativo: adicionando, abrir, fechar } = useEdicaoUnica(`curso:${curso.id}:ppc`);
  const [ano, setAno] = useState("");
  const [paraRemover, setParaRemover] = useState<number | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  const valido = /^\d{4}$/.test(ano.trim());

  function adicionar() {
    if (!valido || pendente) return;
    setErro(null);
    iniciar(async () => {
      const r = await adicionarPpc(curso.id, Number(ano));
      if (r.error) setErro(r.error);
      else {
        setAno("");
        fechar();
      }
    });
  }

  function remover(alvo: number) {
    setErro(null);
    iniciar(async () => {
      const r = await removerPpc(curso.id, alvo);
      setParaRemover(null);
      if (r.error) setErro(r.error);
    });
  }

  return (
    <div className="relative space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {ppcs.map((a) => (
          <span key={a} className={CHIP_PPC}>
            PPC{a}
            <button
              type="button"
              aria-label={`Remover PPC${a}`}
              title={`Remover PPC${a}`}
              onClick={() => setParaRemover(a)}
              className="-mr-1 grid h-4 w-4 place-items-center rounded-full leading-none hover:bg-ufsj-red/20 hover:text-accent"
            >
              ×
            </button>
          </span>
        ))}
        {adicionando ? (
          <input
            autoFocus
            value={ano}
            inputMode="numeric"
            maxLength={4}
            placeholder="Ano"
            aria-label="Ano do novo PPC"
            className="w-16 rounded border border-ufsj-gray/40 bg-card px-2 py-0.5 text-xs text-ink outline-none focus:border-ufsj-red"
            onChange={(e) => setAno(e.target.value.replace(/\D/g, ""))}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                adicionar();
              } else if (e.key === "Escape") {
                setAno("");
                setErro(null);
                fechar();
              }
            }}
          />
        ) : (
          <button
            type="button"
            title="Cadastrar PPC"
            aria-label="Cadastrar PPC"
            onClick={() => {
              setErro(null);
              abrir();
            }}
            className="grid h-6 w-6 place-items-center rounded-full border border-dashed border-ufsj-gray/50 text-ufsj-gray hover:border-ufsj-red hover:text-accent"
          >
            +
          </button>
        )}
      </div>
      {adicionando && (
        <BotoesEdicaoFlutuantes>
          <Botao
            tom="confirmar-hover"
            tamanho="xs"
            onClick={adicionar}
            disabled={!valido || pendente}
          >
            {pendente ? "Salvando…" : "Salvar"}
          </Botao>
          <Botao
            tom="critico-hover"
            tamanho="xs"
            onClick={() => {
              setAno("");
              setErro(null);
              fechar();
            }}
            disabled={pendente}
          >
            Descartar
          </Botao>
        </BotoesEdicaoFlutuantes>
      )}
      {erro && (
        <p role="alert" className="text-xs text-accent">
          {erro}
        </p>
      )}
      {paraRemover !== null && (
        <ModalConfirmacao
          titulo={`Remover o PPC${paraRemover} de ${curso.nome}?`}
          rotuloConfirmar={pendente ? "Removendo…" : "Remover"}
          onCancelar={() => setParaRemover(null)}
          onConfirmar={() => {
            if (!pendente) remover(paraRemover);
          }}
        >
          Só é possível remover um PPC que não tenha disciplinas cadastradas.
        </ModalConfirmacao>
      )}
    </div>
  );
}
