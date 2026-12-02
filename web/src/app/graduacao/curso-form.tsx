"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  type RefObject,
} from "react";
import { atualizarCurso, criarCurso, type CursoFormState } from "./cursos-actions";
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
  periodos: number;
};

/**
 * Há campo preenchido (modificação não salva) no formulário de cadastro? O
 * "ativo" nasce marcado, então não conta como preenchimento.
 */
export function cursoFormSujo(form: HTMLFormElement | null): boolean {
  if (!form) return false;
  for (const [nome, v] of new FormData(form).entries()) {
    if (nome === "ativo") continue;
    if (typeof v === "string" && v.trim() !== "") return true;
  }
  return false;
}

/**
 * Formulário de curso, usado tanto no cadastro (curso=undefined) quanto na
 * edição inline de um curso existente.
 */
export function CursoForm({
  curso,
  embutido = false,
  formRef,
  onSalvo,
}: {
  curso?: CursoDados;
  /** Dentro da barra do modo edição: sem o cartão em volta. */
  embutido?: boolean;
  formRef?: RefObject<HTMLFormElement | null>;
  /** Salvo com sucesso: quem chama já pode fechar o formulário. */
  onSalvo?: () => void;
}) {
  const action = curso ? atualizarCurso.bind(null, curso.id) : criarCurso;
  const [state, formAction, pending] = useActionState<CursoFormState, FormData>(
    action,
    undefined,
  );

  useEffect(() => {
    if (state?.ok) onSalvo?.();
  }, [state, onSalvo]);

  return (
    <form
      ref={formRef}
      // `onSubmit` em vez de `action`: o React 19 zera o formulário após uma
      // action, o que apagaria os campos quando o cadastro falha.
      onSubmit={(e) => {
        e.preventDefault();
        const dados = new FormData(e.currentTarget);
        startTransition(() => formAction(dados));
      }}
      className={
        embutido
          ? ""
          : "rounded-lg border border-ufsj-gray/30 bg-card p-5 shadow-sm"
      }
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
        <div>
          <label className="block text-sm font-medium" htmlFor={`periodos-${curso?.id ?? "novo"}`}>
            Períodos
          </label>
          <input
            id={`periodos-${curso?.id ?? "novo"}`}
            name="periodos"
            type="number"
            required
            min={1}
            max={20}
            defaultValue={curso?.periodos ?? 10}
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
        {/* No cadastro, o nome do(a) coordenador(a) fica de fora: ele virá de
            um usuário de coordenação criado depois para o curso. */}
        {curso && (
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
        )}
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
