"use client";

import { useState, useTransition } from "react";
import type { PapelUsuario } from "@/db/schema";
import { AcoesUsuario } from "./acoes-usuario";
import {
  atualizarUsuario,
  reenviarLinkSenha,
  type UsuarioFormState,
} from "./actions";

const selectClass =
  "rounded border border-ufsj-gray/40 px-2 py-1 focus:outline-none focus:ring-2 focus:ring-ufsj-red/40";
const acaoClass = "text-ufsj-red underline hover:opacity-80 disabled:opacity-50";

export type CursoOpcao = { id: string; nome: string };

type Usuario = {
  id: string;
  nome: string;
  email: string;
  papel: PapelUsuario;
  cursoId: string | null;
  ativo: boolean;
};

/**
 * Linha editável da tabela de usuários: papel, curso (para coordenação) e
 * ativação mudam na hora (server action); "reenviar link" dispara novo
 * convite de senha.
 */
export function LinhaUsuario({
  usuario,
  cursos,
  souEu,
}: {
  usuario: Usuario;
  cursos: CursoOpcao[];
  souEu: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [estado, setEstado] = useState<UsuarioFormState>();

  function salvar(mudanca: Partial<Pick<Usuario, "papel" | "cursoId" | "ativo">>) {
    startTransition(async () => {
      setEstado(
        await atualizarUsuario(usuario.id, {
          nome: usuario.nome,
          papel: mudanca.papel ?? usuario.papel,
          cursoId:
            mudanca.cursoId !== undefined ? mudanca.cursoId : usuario.cursoId,
          ativo: mudanca.ativo ?? usuario.ativo,
        }),
      );
    });
  }

  return (
    <tr className={`align-top ${usuario.ativo ? "" : "opacity-60"}`}>
      <td className="px-4 py-3 font-medium">
        {usuario.nome}
        {souEu && <span className="ml-2 text-xs text-ufsj-gray">(você)</span>}
      </td>
      <td className="px-4 py-3 text-ufsj-gray">{usuario.email}</td>
      <td className="px-4 py-3">
        <select
          value={usuario.papel}
          disabled={pending || souEu}
          onChange={(e) => {
            const papel = e.target.value as PapelUsuario;
            // Colegiado exige curso: sem um, já parte do primeiro da lista
            // (senão o seletor de curso nem chegaria a aparecer).
            salvar({
              papel,
              ...(papel === "colegiado" && !usuario.cursoId
                ? { cursoId: cursos[0]?.id ?? null }
                : {}),
            });
          }}
          className={selectClass}
        >
          <option value="visualizacao">visualização</option>
          <option value="colegiado">colegiado</option>
          <option value="coordenacao">coordenação</option>
          <option value="admin">admin</option>
        </select>
      </td>
      <td className="px-4 py-3">
        {usuario.papel === "coordenacao" || usuario.papel === "colegiado" ? (
          <select
            value={usuario.cursoId ?? ""}
            disabled={pending}
            onChange={(e) => salvar({ cursoId: e.target.value || null })}
            className={selectClass}
          >
            {usuario.papel === "coordenacao" && (
              <option value="">SIGRA — todos</option>
            )}
            {cursos.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        ) : (
          <span className="text-ufsj-gray">—</span>
        )}
      </td>
      <td className="px-4 py-3">
        {usuario.ativo ? "ativo" : "desativado"}
      </td>
      <td className="px-4 py-3 text-right">
        <div className="flex items-center justify-end gap-4 text-sm">
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              startTransition(async () =>
                setEstado(await reenviarLinkSenha(usuario.id)),
              )
            }
            className={acaoClass}
          >
            Reenviar link de senha
          </button>
          {!souEu && (
            <button
              type="button"
              disabled={pending}
              onClick={() => salvar({ ativo: !usuario.ativo })}
              className={acaoClass}
            >
              {usuario.ativo ? "Desativar" : "Reativar"}
            </button>
          )}
          {!souEu && (
            <AcoesUsuario usuarioId={usuario.id} nome={usuario.nome} />
          )}
        </div>
        {estado?.error && (
          <p className="mt-2 text-right text-xs text-accent">{estado.error}</p>
        )}
        {estado?.ok && <p className="mt-2 text-right text-xs">{estado.ok}</p>}
      </td>
    </tr>
  );
}
