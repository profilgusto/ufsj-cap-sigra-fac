"use client";

import { useActionState, useState } from "react";
import type { PapelUsuario } from "@/db/schema";
import type { CursoOpcao } from "./linha-usuario";
import { criarUsuario, type UsuarioFormState } from "./actions";
import { classesBotao } from "@/components/botao";

const inputClass =
  "w-full rounded border border-ufsj-gray/40 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-ufsj-red/40";
const buttonClass =
  classesBotao({ tamanho: "lg" });

/**
 * Cadastro de usuário: sem campo de senha — o sistema envia por email um
 * link (24h) para a própria pessoa definir a senha. Papel "coordenação"
 * exige indicar o curso (ou SIGRA = todos os cursos).
 */
export function UsuarioForm({ cursos }: { cursos: CursoOpcao[] }) {
  const [state, action, pending] = useActionState<UsuarioFormState, FormData>(
    criarUsuario,
    undefined,
  );
  const [papel, setPapel] = useState<PapelUsuario>("visualizacao");

  return (
    <form
      action={action}
      className="rounded-lg border border-ufsj-gray/30 bg-card p-5 shadow-sm"
    >
      <div className="grid gap-4 sm:grid-cols-[2fr_2fr_1fr_auto] sm:items-end">
        <div>
          <label htmlFor="nome" className="block text-sm font-medium">
            Nome
          </label>
          <input id="nome" name="nome" required className={`${inputClass} mt-2`} />
        </div>
        <div>
          <label htmlFor="email" className="block text-sm font-medium">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            placeholder="pessoa@ufsj.edu.br"
            className={`${inputClass} mt-2`}
          />
        </div>
        <div>
          <label htmlFor="papel" className="block text-sm font-medium">
            Papel
          </label>
          <select
            id="papel"
            name="papel"
            value={papel}
            onChange={(e) => setPapel(e.target.value as PapelUsuario)}
            className={`${inputClass} mt-2`}
          >
            <option value="visualizacao">visualização</option>
            <option value="colegiado">colegiado</option>
            <option value="coordenacao">coordenação</option>
            <option value="admin">admin</option>
          </select>
        </div>
        <button type="submit" disabled={pending} className={buttonClass}>
          {pending ? "Enviando…" : "Cadastrar"}
        </button>
      </div>
      {(papel === "coordenacao" || papel === "colegiado") && (
        <div className="mt-4 max-w-sm">
          <label htmlFor="cursoId" className="block text-sm font-medium">
            {papel === "colegiado" ? "Curso do colegiado" : "Curso da coordenação"}
          </label>
          <select
            id="cursoId"
            name="cursoId"
            required={papel === "colegiado"}
            className={`${inputClass} mt-2`}
          >
            {papel === "coordenacao" ? (
              <option value="">SIGRA — todos os cursos</option>
            ) : (
              <option value="">Selecione o curso…</option>
            )}
            {cursos.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </div>
      )}
      <p className="mt-3 text-xs text-ufsj-gray">
        A pessoa recebe por email um link para definir a própria senha
        (válido por 24 horas).
      </p>
      {state?.error && <p className="mt-3 text-sm text-accent">{state.error}</p>}
      {state?.ok && <p className="mt-3 text-sm">{state.ok}</p>}
    </form>
  );
}
