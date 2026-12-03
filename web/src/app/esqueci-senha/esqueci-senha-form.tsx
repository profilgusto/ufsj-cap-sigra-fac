"use client";

import { useActionState } from "react";
import {
  solicitarRedefinicao,
  type EsqueciSenhaFormState,
} from "./actions";
import { classesBotao } from "@/components/botao";

const inputClass =
  "w-full rounded border border-ufsj-gray/40 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-ufsj-red/40";
const buttonClass =
  classesBotao({ tamanho: "lg" });

export function EsqueciSenhaForm() {
  const [state, action, pending] = useActionState<
    EsqueciSenhaFormState,
    FormData
  >(solicitarRedefinicao, undefined);

  if (state?.enviado) {
    return (
      <div className="rounded-lg border border-ufsj-gray/30 bg-card p-5 shadow-sm">
        <p className="text-sm">
          Se o e-mail informado estiver cadastrado, o link de redefinição foi
          enviado. Confira sua caixa de entrada (e o spam).
        </p>
      </div>
    );
  }

  return (
    <form
      action={action}
      className="rounded-lg border border-ufsj-gray/30 bg-card p-5 shadow-sm"
    >
      <label htmlFor="email" className="block text-sm font-medium">
        E-mail
      </label>
      <div className="mt-2 flex flex-col gap-3 sm:flex-row">
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="username"
          placeholder="voce@ufsj.edu.br"
          className={inputClass}
        />
        <button type="submit" disabled={pending} className={buttonClass}>
          {pending ? "Enviando…" : "Enviar link"}
        </button>
      </div>
      {state?.error && <p className="mt-3 text-sm text-accent">{state.error}</p>}
    </form>
  );
}
