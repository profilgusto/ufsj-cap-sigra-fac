"use client";

import Link from "next/link";
import { useActionState } from "react";
import { entrar, type LoginFormState } from "./actions";
import { classesBotao } from "@/components/botao";

const inputClass =
  "w-full rounded border border-ufsj-gray/40 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-ufsj-red/40";
const buttonClass =
  classesBotao({ tamanho: "lg", className: "w-full" });

export function LoginForm({
  voltar,
  titulo,
  onSolicitarCadastro,
}: {
  voltar?: string;
  /** Título opcional no topo do formulário (ex.: no popover do portal). */
  titulo?: string;
  /** Quando informado, mostra o link "Solicitar cadastro" ao lado de "Esqueci minha senha". */
  onSolicitarCadastro?: () => void;
}) {
  const [state, action, pending] = useActionState<LoginFormState, FormData>(
    entrar,
    undefined,
  );

  return (
    <form
      action={action}
      className="rounded-lg border border-ufsj-gray/30 bg-card p-5 shadow-sm"
    >
      {titulo && <h2 className="mb-4 text-base font-bold">{titulo}</h2>}
      {voltar && <input type="hidden" name="voltar" value={voltar} />}
      <label htmlFor="email" className="block text-sm font-medium">
        E-mail
      </label>
      <input
        id="email"
        name="email"
        type="email"
        required
        autoComplete="username"
        placeholder="seu-email@ufsj.edu.br"
        defaultValue={state?.email}
        className={`${inputClass} mt-2`}
      />
      <label htmlFor="senha" className="mt-4 block text-sm font-medium">
        Senha
      </label>
      <input
        id="senha"
        name="senha"
        type="password"
        required
        autoComplete="current-password"
        className={`${inputClass} mt-2`}
      />
      {state?.error && (
        <p className="mt-3 text-sm text-accent">{state.error}</p>
      )}
      <button type="submit" disabled={pending} className={`${buttonClass} mt-5`}>
        {pending ? "Entrando…" : "Entrar"}
      </button>
      <p className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm">
        <Link
          href="/esqueci-senha"
          className="text-ufsj-red underline hover:opacity-80"
        >
          Esqueci minha senha
        </Link>
        {onSolicitarCadastro && (
          <button
            type="button"
            onClick={onSolicitarCadastro}
            className="text-ufsj-red underline hover:opacity-80"
          >
            Solicitar cadastro
          </button>
        )}
      </p>
    </form>
  );
}
