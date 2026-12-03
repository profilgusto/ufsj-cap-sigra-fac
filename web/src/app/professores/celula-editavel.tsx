"use client";

import { useEffect, useState, useTransition } from "react";
import { useMarcarSujo } from "./professores-acoes";
import { Botao } from "@/components/botao";
import { BotoesEdicaoFlutuantes } from "@/components/botoes-edicao-flutuantes";
import { useEdicaoUnica } from "@/components/edicao-unica";
import { ChipSelect } from "../disciplinas/nova/chip-select";
import { atualizarProfessor } from "./actions";
import { useDestaqueAlteracoes } from "@/components/guarda-alteracoes";

const EMAIL_INSTITUCIONAL = /^[^@\s]+@ufsj\.edu\.br$/i;

export type Professor = {
  id: string;
  nome: string;
  departamento: string;
  email: string;
};

export type CampoProfessor = "nome" | "departamento" | "email";

/** Mesmas regras do servidor (professorSchema). */
function valido(campo: CampoProfessor, v: string): boolean {
  const t = v.trim();
  if (campo === "nome") return t.length >= 3;
  if (campo === "departamento") return t.length >= 2;
  return EMAIL_INSTITUCIONAL.test(t);
}

const INPUT =
  "w-full rounded border border-ufsj-gray/40 bg-card px-2 py-1 text-sm text-ink outline-none focus:border-ufsj-red";

/**
 * Valor de um campo na tabela, no modo "Editar": o cursor vira I-beam ao
 * passar o mouse e, ao clicar, o valor vira um campo editável com os botões
 * "Salvar" e "Descartar" suspensos na diagonal. Cada campo é salvo sozinho.
 */
export function CelulaEditavel({
  professor,
  campo,
  departamentos,
}: {
  professor: Professor;
  campo: CampoProfessor;
  departamentos: string[];
}) {
  const valor = professor[campo];
  // Um campo por vez: abrir outro campo fecha (e descarta) este.
  const {
    ativo: editando,
    abrir: abrirUnico,
    fechar,
  } = useEdicaoUnica(`professor:${professor.id}:${campo}`);
  const [rascunho, setRascunho] = useState(valor);
  const [aviso, setAviso] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  function abrir() {
    setRascunho(valor);
    setAviso(null);
    setErro(null);
    abrirUnico();
  }

  function descartar() {
    fechar();
    setAviso(null);
    setErro(null);
  }

  // Informa à barra se este campo tem alteração não salva (para confirmar o
  // descarte ao fechar a edição); ao desmontar, deixa de contar.
  const marcarSujo = useMarcarSujo();
  const idSujo = `${professor.id}:${campo}`;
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
      const { id, ...atuais } = professor;
      const r = await atualizarProfessor(id, { ...atuais, [campo]: rascunho });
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
        className="-mx-2 cursor-text rounded px-2 py-0.5 hover:bg-ufsj-gray/10"
      >
        {valor}
      </div>
    );
  }

  return (
    <div className="relative">
      {campo === "departamento" ? (
        <ChipSelect
          name={`departamento-${professor.id}`}
          options={departamentos}
          defaultValues={valor ? [valor] : []}
          rotuloItem="um departamento"
          completarUnico
          autoFocus
          placeholder="Depto."
          className={INPUT}
          onChange={(v) => setRascunho(v[0] ?? "")}
        />
      ) : (
        <input
          autoFocus
          type={campo === "email" ? "email" : "text"}
          value={rascunho}
          aria-label={campo === "nome" ? "Nome" : "E-mail"}
          className={INPUT}
          onChange={(e) => {
            setRascunho(e.target.value);
            setAviso(null);
          }}
          onBlur={() => {
            if (campo === "email" && rascunho.trim() !== "" && !valido(campo, rascunho)) {
              setAviso("Somente e-mails “@ufsj.edu.br” são aceitos.");
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              salvar();
            } else if (e.key === "Escape") descartar();
          }}
        />
      )}
      {(aviso || erro) && (
        <p role="alert" className="mt-1 text-xs text-accent">
          {aviso ?? erro}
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
