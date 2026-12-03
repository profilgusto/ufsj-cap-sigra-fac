"use client";

import { useEffect, useState, useTransition } from "react";
import type { PapelUsuario } from "@/db/schema";
import { Botao } from "@/components/botao";
import { BotoesEdicaoFlutuantes } from "@/components/botoes-edicao-flutuantes";
import { useEdicaoUnica } from "@/components/edicao-unica";
import { atualizarUsuario } from "./actions";
import type { CursoOpcao } from "./linha-usuario";
import { useMarcarSujo } from "./usuarios-cadastro";
import { useDestaqueAlteracoes } from "@/components/guarda-alteracoes";

export type UsuarioEditavel = {
  id: string;
  nome: string;
  papel: PapelUsuario;
  cursoId: string | null;
  ativo: boolean;
};

export type CampoUsuario = "nome" | "papel" | "curso" | "situacao";

export const ROTULO_PAPEL_UI: Record<PapelUsuario, string> = {
  coordenacao: "coordenação",
  colegiado: "colegiado",
  sigra: "sigra",
  admin: "admin",
};

/** Coordenação e colegiado são presos a um curso (mesma regra do servidor). */
const exigeCurso = (p: PapelUsuario) => p === "coordenacao" || p === "colegiado";

const INPUT =
  "w-full rounded border border-ufsj-gray/40 bg-card px-2 py-1 text-sm text-ink outline-none focus:border-ufsj-red";

/**
 * Valor de um campo na tabela, no modo "Editar": o cursor vira I-beam ao
 * passar o mouse e, ao clicar, o valor vira um campo editável com os botões
 * "Salvar" e "Descartar" suspensos na diagonal. Cada campo é salvo sozinho.
 * Ao trocar o papel para coordenação/colegiado, o curso também é pedido (é
 * obrigatório nesses papéis) e salvo junto.
 */
export function CelulaEditavel({
  usuario,
  campo,
  cursos,
}: {
  usuario: UsuarioEditavel;
  campo: CampoUsuario;
  cursos: CursoOpcao[];
}) {
  const valorAtual =
    campo === "nome"
      ? usuario.nome
      : campo === "papel"
        ? ROTULO_PAPEL_UI[usuario.papel]
        : campo === "curso"
          ? (cursos.find((c) => c.id === usuario.cursoId)?.nome ?? "—")
          : usuario.ativo
          ? "ativo"
          : "desativado";

  // Um campo por vez: abrir outro campo fecha (e descarta) este.
  const {
    ativo: editando,
    abrir: abrirUnico,
    fechar,
  } = useEdicaoUnica(`usuario:${usuario.id}:${campo}`);
  const [nome, setNome] = useState(usuario.nome);
  const [papel, setPapel] = useState(usuario.papel);
  const [cursoId, setCursoId] = useState(usuario.cursoId);
  const [ativo, setAtivo] = useState(usuario.ativo);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  function abrir() {
    setNome(usuario.nome);
    setPapel(usuario.papel);
    setCursoId(usuario.cursoId);
    setAtivo(usuario.ativo);
    setErro(null);
    abrirUnico();
  }

  function descartar() {
    fechar();
    setErro(null);
  }

  const mudou =
    campo === "nome"
      ? nome.trim() !== usuario.nome
      : campo === "papel"
        ? papel !== usuario.papel ||
          (exigeCurso(papel) && cursoId !== usuario.cursoId)
        : campo === "curso"
          ? cursoId !== usuario.cursoId
          : ativo !== usuario.ativo;
  const valido =
    campo === "nome"
      ? nome.trim().length >= 3
      : campo === "papel"
        ? !exigeCurso(papel) || !!cursoId
        : campo === "curso"
          ? !!cursoId
          : true;
  const podeSalvar = mudou && valido;

  // Informa à barra se este campo tem alteração não salva (para confirmar o
  // descarte ao fechar a edição); ao desmontar, deixa de contar.
  const marcarSujo = useMarcarSujo();
  const idSujo = `${usuario.id}:${campo}`;
  const sujo = editando && mudou;
  // Aviso de descarte visível: os botões desta célula (a suja) chamam atenção.
  const destacar = useDestaqueAlteracoes() && sujo;
  useEffect(() => {
    marcarSujo(idSujo, sujo);
  }, [marcarSujo, idSujo, sujo]);
  useEffect(() => () => marcarSujo(idSujo, false), [marcarSujo, idSujo]);

  function salvar() {
    if (!podeSalvar || pendente) return;
    setErro(null);
    iniciar(async () => {
      const r = await atualizarUsuario(usuario.id, {
        nome: campo === "nome" ? nome : usuario.nome,
        papel: campo === "papel" ? papel : usuario.papel,
        cursoId:
          campo === "papel"
            ? exigeCurso(papel)
              ? cursoId
              : null
            : campo === "curso"
              ? cursoId
              : usuario.cursoId,
        ativo: campo === "situacao" ? ativo : usuario.ativo,
      });
      if (r?.error) setErro(r.error);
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
        {valorAtual}
      </div>
    );
  }

  const teclas = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      salvar();
    } else if (e.key === "Escape") descartar();
  };

  return (
    <div className="relative">
      {campo === "nome" && (
        <input
          autoFocus
          value={nome}
          aria-label="Nome"
          className={INPUT}
          onChange={(e) => setNome(e.target.value)}
          onKeyDown={teclas}
        />
      )}
      {campo === "papel" && (
        <div className="space-y-1.5">
          <select
            autoFocus
            value={papel}
            aria-label="Papel"
            className={INPUT}
            onChange={(e) => setPapel(e.target.value as PapelUsuario)}
            onKeyDown={(e) => e.key === "Escape" && descartar()}
          >
            {(Object.keys(ROTULO_PAPEL_UI) as PapelUsuario[]).map((p) => (
              <option key={p} value={p}>
                {ROTULO_PAPEL_UI[p]}
              </option>
            ))}
          </select>
          {exigeCurso(papel) && (
            <select
              value={cursoId ?? ""}
              aria-label="Curso"
              className={INPUT}
              onChange={(e) => setCursoId(e.target.value || null)}
              onKeyDown={(e) => e.key === "Escape" && descartar()}
            >
              <option value="">Selecione o curso…</option>
              {cursos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          )}
        </div>
      )}
      {campo === "curso" && (
        <select
          autoFocus
          value={cursoId ?? ""}
          aria-label="Curso"
          className={INPUT}
          onChange={(e) => setCursoId(e.target.value || null)}
          onKeyDown={(e) => e.key === "Escape" && descartar()}
        >
          <option value="">Selecione o curso…</option>
          {cursos.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </select>
      )}
      {campo === "situacao" && (
        <select
          autoFocus
          value={ativo ? "ativo" : "desativado"}
          aria-label="Situação"
          className={INPUT}
          onChange={(e) => setAtivo(e.target.value === "ativo")}
          onKeyDown={(e) => e.key === "Escape" && descartar()}
        >
          <option value="ativo">ativo</option>
          <option value="desativado">desativado</option>
        </select>
      )}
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
