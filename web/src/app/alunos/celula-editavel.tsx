"use client";

import { useEffect, useState, useTransition, type ReactNode } from "react";
import { Botao } from "@/components/botao";
import { BotoesEdicaoFlutuantes } from "@/components/botoes-edicao-flutuantes";
import { useEdicaoUnica } from "@/components/edicao-unica";
import { atualizarAluno } from "./actions";
import { useMarcarSujo } from "./alunos-acoes";
import { useDestaqueAlteracoes } from "@/components/guarda-alteracoes";

const EMAIL_DISCENTE = /^[^@\s]+@aluno\.ufsj\.edu\.br$/i;

export type AlunoEditavel = {
  id: string;
  matricula: string;
  nome: string;
  email: string | null;
  periodoIngresso: string;
};

export type CampoAluno = "nome" | "matricula" | "periodoIngresso" | "email";

const ROTULO: Record<CampoAluno, string> = {
  nome: "Nome",
  matricula: "Matrícula",
  periodoIngresso: "Ingresso",
  email: "E-mail",
};

/** Mesmas regras do servidor (alunoSchema). */
function valido(campo: CampoAluno, v: string): boolean {
  const t = v.trim();
  if (campo === "nome") return t.length >= 3;
  if (campo === "matricula") return /^\d{6,10}$/.test(t);
  if (campo === "periodoIngresso") return /^\d{4}\.[12]$/.test(t);
  return EMAIL_DISCENTE.test(t);
}

const INPUT =
  "w-full rounded border border-ufsj-gray/40 bg-card px-2 py-1 text-sm font-normal normal-case text-ink outline-none focus:border-ufsj-red";

/**
 * Valor de um campo na tabela, no modo "Editar": ao clicar vira um campo
 * editável com "Salvar" e "Descartar" suspensos. Cada campo é salvo sozinho.
 */
export function CelulaEditavel({
  aluno,
  campo,
  children,
}: {
  aluno: AlunoEditavel;
  campo: CampoAluno;
  /** Aparência do valor quando não está em edição. */
  children: ReactNode;
}) {
  const valor = aluno[campo] ?? "";
  // Um campo por vez: abrir outro campo fecha (e descarta) este.
  const {
    ativo: editando,
    abrir: abrirUnico,
    fechar,
  } = useEdicaoUnica(`aluno:${aluno.id}:${campo}`);
  const [rascunho, setRascunho] = useState(valor);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  function abrir() {
    setRascunho(valor);
    setErro(null);
    abrirUnico();
  }

  function descartar() {
    fechar();
    setErro(null);
  }

  // Informa à barra se este campo tem alteração não salva; ao desmontar,
  // deixa de contar.
  const marcarSujo = useMarcarSujo();
  const idSujo = `${aluno.id}:${campo}`;
  const sujo = editando && rascunho.trim() !== valor;
  // Aviso de descarte visível: os botões desta célula (a suja) chamam atenção.
  const destacar = useDestaqueAlteracoes() && sujo;
  useEffect(() => {
    marcarSujo(idSujo, sujo);
  }, [marcarSujo, idSujo, sujo]);
  useEffect(() => () => marcarSujo(idSujo, false), [marcarSujo, idSujo]);

  const podeSalvar = valido(campo, rascunho) && rascunho.trim() !== valor;

  function salvar() {
    if (!podeSalvar || pendente) return;
    setErro(null);
    iniciar(async () => {
      const { id, ...atuais } = aluno;
      const r = await atualizarAluno(id, {
        ...atuais,
        email: atuais.email ?? "",
        [campo]: rascunho,
      });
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
        {children}
      </div>
    );
  }

  return (
    <div className="relative">
      <input
        autoFocus
        type={campo === "email" ? "email" : "text"}
        value={rascunho}
        aria-label={ROTULO[campo]}
        className={INPUT}
        onChange={(e) => {
          setRascunho(e.target.value);
          setErro(null);
        }}
        onBlur={() => {
          if (campo === "email" && rascunho.trim() !== "" && !valido(campo, rascunho)) {
            setErro("Somente e-mails “@aluno.ufsj.edu.br” são aceitos.");
          }
        }}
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
      {/* Suspensos acima, à direita do campo (respeitam a viewport). */}
      <BotoesEdicaoFlutuantes>
        <Botao
          tom={destacar ? "confirmar" : "confirmar-hover"}
          tamanho="xs"
          onClick={salvar}
          disabled={!podeSalvar || pendente}
        >
          {pendente ? "Salvando…" : "Salvar"}
        </Botao>
        <Botao
          tom={destacar ? "critico" : "critico-hover"}
          tamanho="xs"
          onClick={descartar}
          disabled={pendente}
        >
          Descartar
        </Botao>
      </BotoesEdicaoFlutuantes>
    </div>
  );
}
