"use client";

import { useActionState, useEffect, useState } from "react";
import {
  enviarCodigo,
  escolherCurso,
  verificarCodigo,
  type VerificacaoFormState,
} from "./actions";
import { classesBotao } from "@/components/botao";

const inputClass =
  "w-full rounded border border-ufsj-gray/40 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-ufsj-red/40";
const buttonClass =
  classesBotao({ tamanho: "lg" });

/**
 * Verificação do email do discente em duas fases: (1) envio do código de
 * 6 dígitos para o email @aluno.ufsj.edu.br; (2) confirmação do código.
 * Ao confirmar, a action redireciona para /inscricao-periodica-formulario/[token].
 */
export function VerificacaoEmail() {
  const [envio, enviarAction, enviando] = useActionState<
    VerificacaoFormState,
    FormData
  >(enviarCodigo, undefined);
  const [verif, verificarAction, verificando] = useActionState<
    VerificacaoFormState,
    FormData
  >(verificarCodigo, undefined);
  const [escolha, escolherAction, escolhendo] = useActionState<
    VerificacaoFormState,
    FormData
  >(escolherCurso, undefined);

  // Cooldown do reenvio, iniciado a cada submissão de envio de código
  // (o servidor também impõe; aqui é só UX).
  const [cooldown, setCooldown] = useState(0);
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  // Só a ação mais recente mostra erro: sem isto, um erro antigo de "reenvio"
  // continuava na tela ao lado do erro de um código digitado depois.
  const [ultima, setUltima] = useState<"envio" | "verif">("envio");

  const email = envio?.fase === "codigo" ? envio.email : undefined;

  // Etapa de escolha do curso: o email verificado não consta no espelho de
  // alunos de nenhum curso — o discente indica o curso da solicitação.
  const faseCurso =
    escolha?.fase === "curso" ? escolha : verif?.fase === "curso" ? verif : null;
  if (faseCurso?.email && faseCurso.codigo && faseCurso.cursos) {
    return (
      <div className="rounded-lg border border-ufsj-gray/30 bg-card p-5 shadow-sm">
        <p className="text-sm">
          Não encontramos sua matrícula na lista de alunos sincronizada.
          Selecione o seu curso para continuar.
        </p>
        <form action={escolherAction} className="mt-4">
          <input type="hidden" name="email" value={faseCurso.email} />
          <input type="hidden" name="codigo" value={faseCurso.codigo} />
          <label htmlFor="cursoId" className="block text-sm font-medium">
            Curso
          </label>
          <div className="mt-2 flex flex-col gap-3 sm:flex-row">
            <select id="cursoId" name="cursoId" required className={inputClass}>
              {faseCurso.cursos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
            <button type="submit" disabled={escolhendo} className={buttonClass}>
              {escolhendo ? "Continuando…" : "Continuar"}
            </button>
          </div>
          {escolha?.error && (
            <p className="mt-3 text-sm text-accent">{escolha.error}</p>
          )}
        </form>
      </div>
    );
  }

  if (!email) {
    return (
      <form
        action={enviarAction}
        onSubmit={() => setCooldown(60)}
        className="rounded-lg border border-ufsj-gray/30 bg-card p-5 shadow-sm"
      >
        <label htmlFor="email" className="block text-sm font-medium">
          E-mail institucional
        </label>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row">
          <input
            id="email"
            name="email"
            type="email"
            required
            placeholder="voce@aluno.ufsj.edu.br"
            className={inputClass}
          />
          <button type="submit" disabled={enviando} className={buttonClass}>
            {enviando ? "Enviando…" : "Receber código"}
          </button>
        </div>
        {envio?.error && (
          <p className="mt-3 text-sm text-accent">{envio.error}</p>
        )}
      </form>
    );
  }

  return (
    <div className="rounded-lg border border-ufsj-gray/30 bg-card p-5 shadow-sm">
      <p className="text-sm">
        Enviamos um código de 6 dígitos para <strong>{email}</strong>. Ele
        expira em 15 minutos.
      </p>

      <form
        action={verificarAction}
        onSubmit={() => setUltima("verif")}
        className="mt-4"
      >
        <input type="hidden" name="email" value={email} />
        <label htmlFor="codigo" className="block text-sm font-medium">
          Código de verificação
        </label>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row">
          <input
            id="codigo"
            name="codigo"
            required
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            placeholder="000000"
            autoComplete="one-time-code"
            className={`${inputClass} font-mono tracking-[0.3em] sm:max-w-44`}
          />
          <button type="submit" disabled={verificando} className={buttonClass}>
            {verificando ? "Verificando…" : "Continuar"}
          </button>
        </div>
        {ultima === "verif" && verif?.error && (
          <p className="mt-3 text-sm text-accent">{verif.error}</p>
        )}
        {ultima === "envio" && envio?.error && (
          <p className="mt-3 text-sm text-accent">{envio.error}</p>
        )}
      </form>

      <form
        action={enviarAction}
        onSubmit={() => {
          setCooldown(60);
          setUltima("envio");
        }}
        className="mt-4"
      >
        <input type="hidden" name="email" value={email} />
        <button
          type="submit"
          disabled={enviando || cooldown > 0}
          className="text-sm text-ufsj-red underline hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {cooldown > 0
            ? `Reenviar código (aguarde ${cooldown}s)`
            : "Reenviar código"}
        </button>
      </form>
    </div>
  );
}
