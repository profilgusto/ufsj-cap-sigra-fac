"use client";

import { useActionState, useState } from "react";
import { atualizarCurso, criarCurso, type CursoFormState } from "./actions";
import { classesBotao } from "@/components/botao";

const inputClass =
  "w-full rounded border border-ufsj-gray/40 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-ufsj-red/40";
const buttonClass =
  classesBotao({ tamanho: "lg" });

export type CursoDados = {
  id: string;
  nome: string;
  sigla: string;
  nomeCoordenadoria: string;
  emailCoordenacao: string | null;
  nomeCoordenador: string | null;
  ativo: boolean;
};

/**
 * Formulário de curso, usado tanto no cadastro (curso=undefined) quanto na
 * edição inline de um curso existente.
 */
export function CursoForm({ curso }: { curso?: CursoDados }) {
  const action = curso ? atualizarCurso.bind(null, curso.id) : criarCurso;
  const [state, formAction, pending] = useActionState<CursoFormState, FormData>(
    action,
    undefined,
  );

  return (
    <form
      action={formAction}
      className="rounded-lg border border-ufsj-gray/30 bg-card p-5 shadow-sm"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-sm font-medium" htmlFor={`nome-${curso?.id ?? "novo"}`}>
            Nome do curso
          </label>
          <input
            id={`nome-${curso?.id ?? "novo"}`}
            name="nome"
            required
            defaultValue={curso?.nome}
            placeholder="Engenharia Civil"
            className={`${inputClass} mt-2`}
          />
        </div>
        <div>
          <label className="block text-sm font-medium" htmlFor={`sigla-${curso?.id ?? "novo"}`}>
            Sigla (URL)
          </label>
          <input
            id={`sigla-${curso?.id ?? "novo"}`}
            name="sigla"
            required
            defaultValue={curso?.sigla}
            placeholder="civil"
            className={`${inputClass} mt-2`}
          />
        </div>
        <div className="sm:col-span-2">
          <label
            className="block text-sm font-medium"
            htmlFor={`coordenadoria-${curso?.id ?? "novo"}`}
          >
            Nome da coordenadoria (cabeçalho do PDF)
          </label>
          <input
            id={`coordenadoria-${curso?.id ?? "novo"}`}
            name="nomeCoordenadoria"
            required
            defaultValue={curso?.nomeCoordenadoria}
            placeholder="COORDENADORIA DO CURSO DE ENGENHARIA CIVIL"
            className={`${inputClass} mt-2`}
          />
        </div>
        <div>
          <label
            className="block text-sm font-medium"
            htmlFor={`email-${curso?.id ?? "novo"}`}
          >
            Email da coordenação (opcional)
          </label>
          <input
            id={`email-${curso?.id ?? "novo"}`}
            name="emailCoordenacao"
            type="email"
            defaultValue={curso?.emailCoordenacao ?? ""}
            placeholder="coord@ufsj.edu.br"
            className={`${inputClass} mt-2`}
          />
        </div>
        <div>
          <label
            className="block text-sm font-medium"
            htmlFor={`coordenador-${curso?.id ?? "novo"}`}
          >
            Nome do(a) coordenador(a) (assinatura do PDF, opcional)
          </label>
          <input
            id={`coordenador-${curso?.id ?? "novo"}`}
            name="nomeCoordenador"
            defaultValue={curso?.nomeCoordenador ?? ""}
            className={`${inputClass} mt-2`}
          />
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between gap-4">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="ativo"
            defaultChecked={curso?.ativo ?? true}
            className="h-4 w-4 accent-ufsj-red"
          />
          Curso ativo (aparece nos seletores)
        </label>
        <button type="submit" disabled={pending} className={buttonClass}>
          {pending ? "Salvando…" : curso ? "Salvar" : "Cadastrar"}
        </button>
      </div>
      {state?.error && <p className="mt-3 text-sm text-accent">{state.error}</p>}
      {state?.ok && <p className="mt-3 text-sm">{state.ok}</p>}
    </form>
  );
}

/** Cartão expansível de um curso na lista (fechado mostra só o resumo). */
export function CursoCard({ curso }: { curso: CursoDados }) {
  const [aberto, setAberto] = useState(false);
  return (
    <div className={curso.ativo ? "" : "opacity-60"}>
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-expanded={aberto}
        className="flex w-full items-center justify-between rounded-lg border border-ufsj-gray/30 bg-card px-5 py-4 text-left shadow-sm hover:border-ufsj-gray/50"
      >
        <span>
          <span className="font-medium">{curso.nome}</span>
          <span className="ml-2 text-sm text-ufsj-gray">
            ?curso={curso.sigla}
            {curso.ativo ? "" : " · inativo"}
          </span>
        </span>
        <span className="text-sm text-ufsj-red underline">
          {aberto ? "Fechar" : "Editar"}
        </span>
      </button>
      {aberto && (
        <div className="mt-2">
          <CursoForm curso={curso} />
        </div>
      )}
    </div>
  );
}
