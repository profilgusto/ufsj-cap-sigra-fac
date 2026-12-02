"use client";

import { useActionState } from "react";
import { redefinirSenha, type RedefinirSenhaFormState } from "./actions";
import { classesBotao } from "@/components/botao";

const inputClass =
  "w-full rounded border border-ufsj-gray/40 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-ufsj-red/40";
const buttonClass =
  classesBotao({ tamanho: "lg", className: "w-full" });

export function RedefinirSenhaForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<
    RedefinirSenhaFormState,
    FormData
  >(redefinirSenha.bind(null, token), undefined);

  return (
    <form
      action={action}
      className="rounded-lg border border-ufsj-gray/30 bg-card p-5 shadow-sm"
    >
      <label htmlFor="senha" className="block text-sm font-medium">
        Nova senha
      </label>
      <input
        id="senha"
        name="senha"
        type="password"
        required
        minLength={8}
        autoComplete="new-password"
        className={`${inputClass} mt-2`}
      />
      <label htmlFor="confirmacao" className="mt-4 block text-sm font-medium">
        Repita a senha
      </label>
      <input
        id="confirmacao"
        name="confirmacao"
        type="password"
        required
        minLength={8}
        autoComplete="new-password"
        className={`${inputClass} mt-2`}
      />
      {state?.error && <p className="mt-3 text-sm text-accent">{state.error}</p>}
      <button type="submit" disabled={pending} className={`${buttonClass} mt-5`}>
        {pending ? "Salvando…" : "Salvar senha"}
      </button>
    </form>
  );
}
