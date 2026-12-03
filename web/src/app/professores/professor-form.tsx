"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useState,
  type RefObject,
} from "react";
import { criarProfessor } from "./actions";
import { ChipSelect } from "../disciplinas/nova/chip-select";
import { Botao } from "@/components/botao";
import { useDestaqueAlteracoes } from "@/components/guarda-alteracoes";

const EMAIL_INSTITUCIONAL = /^[^@\s]+@ufsj\.edu\.br$/i;

/** Há algum campo preenchido (modificação não salva)? */
export function formularioSujo(form: HTMLFormElement | null): boolean {
  if (!form) return false;
  for (const [, v] of new FormData(form).entries()) {
    if (typeof v === "string" && v.trim() !== "") return true;
  }
  return false;
}

export function ProfessorForm({
  departamentos,
  formRef,
  onSalvo,
}: {
  departamentos: string[];
  formRef: RefObject<HTMLFormElement | null>;
  /** Cadastro concluído: o formulário já pode ser fechado sem perguntar. */
  onSalvo: () => void;
}) {
  const [state, action, pending] = useActionState(criarProfessor, undefined);
  // Com o aviso de descarte visível, "Cadastrar" chama atenção.
  const destacar = useDestaqueAlteracoes();
  const [avisoDepto, setAvisoDepto] = useState<string | null>(null);
  const [avisoEmail, setAvisoEmail] = useState<string | null>(null);

  useEffect(() => {
    if (state?.ok) {
      onSalvo();
    }
  }, [state, formRef, onSalvo]);

  return (
    <form
      ref={formRef}
      // `onSubmit` em vez de `action`: o React 19 zera o formulário após uma
      // action, o que apagaria os campos quando o cadastro falha.
      onSubmit={(e) => {
        e.preventDefault();
        const dados = new FormData(e.currentTarget);
        startTransition(() => action(dados));
      }}
      className="grid grid-cols-1 gap-3 sm:grid-cols-[2fr_1fr_2fr_auto]"
    >
      <input
        name="nome"
        placeholder="Nome completo"
        required
        className="rounded border border-ufsj-gray/40 px-3 py-2"
      />
      <ChipSelect
        name="departamento"
        options={departamentos}
        required
        rotuloItem="um departamento"
        onAviso={setAvisoDepto}
        completarUnico
        placeholder="Depto. (ex.: DTECH)"
        className="rounded border border-ufsj-gray/40 px-3 py-2"
      />
      <input
        name="email"
        type="email"
        placeholder="email@ufsj.edu.br"
        required
        onFocus={() => setAvisoEmail(null)}
        onChange={() => setAvisoEmail(null)}
        onBlur={(e) => {
          const v = e.target.value.trim();
          setAvisoEmail(
            v !== "" && !EMAIL_INSTITUCIONAL.test(v)
              ? "Somente e-mails “@ufsj.edu.br” são aceitos."
              : null,
          );
        }}
        className="rounded border border-ufsj-gray/40 px-3 py-2"
      />
      <Botao
        type="submit"
        tom={destacar ? "confirmar" : "confirmar-hover"}
        tamanho="lg"
        disabled={pending}
      >
        {pending ? "Salvando…" : "Cadastrar"}
      </Botao>
      {[avisoDepto, avisoEmail, state?.error]
        .filter((m): m is string => Boolean(m))
        .map((m) => (
          <p key={m} role="alert" className="text-sm text-accent sm:col-span-4">
            {m}
          </p>
        ))}
    </form>
  );
}
