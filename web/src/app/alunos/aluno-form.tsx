"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useState,
  type RefObject,
} from "react";
import { Botao } from "@/components/botao";
import { criarAluno } from "./actions";
import { useCursoIdAlunos } from "./alunos-acoes";
import { useDestaqueAlteracoes } from "@/components/guarda-alteracoes";

const EMAIL_DISCENTE = /^[^@\s]+@aluno\.ufsj\.edu\.br$/i;

const INPUT = "rounded border border-ufsj-gray/40 bg-card px-3 py-2";

export function AlunoForm({
  formRef,
  onSalvo,
}: {
  formRef: RefObject<HTMLFormElement | null>;
  /** Cadastro concluído: o formulário já pode ser fechado sem perguntar. */
  onSalvo: () => void;
}) {
  const cursoId = useCursoIdAlunos();
  const [state, action, pending] = useActionState(criarAluno, undefined);
  // Com o aviso de descarte visível, "Cadastrar" chama atenção.
  const destacar = useDestaqueAlteracoes();
  const [aviso, setAviso] = useState<string | null>(null);
  const [avisoEmail, setAvisoEmail] = useState<string | null>(null);

  useEffect(() => {
    if (state?.ok) onSalvo();
  }, [state, onSalvo]);

  return (
    <form
      ref={formRef}
      // `onSubmit` em vez de `action`: o React 19 zera o formulário após uma
      // action, o que apagaria os campos quando o cadastro falha.
      onSubmit={(e) => {
        e.preventDefault();
        const dados = new FormData(e.currentTarget);
        dados.set("cursoId", cursoId);
        startTransition(() => action(dados));
      }}
      className="grid grid-cols-1 gap-3 sm:grid-cols-[2fr_1fr_1fr_2fr_auto]"
    >
      <input name="nome" placeholder="Nome completo" required className={INPUT} />
      <input
        name="matricula"
        placeholder="Matrícula"
        inputMode="numeric"
        pattern="\d{6,10}"
        required
        className={INPUT}
      />
      <input
        name="periodoIngresso"
        placeholder="Ingresso (2022.2)"
        pattern="\d{4}\.[12]"
        required
        onChange={() => setAviso(null)}
        onBlur={(e) => {
          const v = e.target.value.trim();
          setAviso(
            v !== "" && !/^\d{4}\.[12]$/.test(v)
              ? "Ingresso no formato AAAA.P (ex.: 2022.2)."
              : null,
          );
        }}
        className={INPUT}
      />
      <input
        name="email"
        type="email"
        placeholder="email@aluno.ufsj.edu.br"
        required
        onChange={() => setAvisoEmail(null)}
        onBlur={(e) => {
          const v = e.target.value.trim();
          setAvisoEmail(
            v !== "" && !EMAIL_DISCENTE.test(v)
              ? "Somente e-mails “@aluno.ufsj.edu.br” são aceitos."
              : null,
          );
        }}
        className={INPUT}
      />
      <Botao
        type="submit"
        tom={destacar ? "confirmar" : "confirmar-hover"}
        tamanho="lg"
        disabled={pending}
      >
        {pending ? "Salvando…" : "Cadastrar"}
      </Botao>
      {[aviso, avisoEmail, state?.error]
        .filter((m): m is string => Boolean(m))
        .map((m) => (
          <p key={m} role="alert" className="text-sm text-accent sm:col-span-5">
            {m}
          </p>
        ))}
    </form>
  );
}
