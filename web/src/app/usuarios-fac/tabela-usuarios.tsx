"use client";

import { useMemo, useState } from "react";
import type { PapelUsuario } from "@/db/schema";
import { BotaoOrdenacao, type Dir } from "@/components/ordenacao";
import { type CursoOpcao, LinhaUsuario } from "./linha-usuario";

type Usuario = {
  id: string;
  nome: string;
  email: string;
  papel: PapelUsuario;
  cursoId: string | null;
  ativo: boolean;
};

type Campo = "nome" | "email" | "papel" | "curso" | "situacao";

/** Tabela de usuários com ordenação por qualquer coluna: clicar num título
 *  ordena de forma ascendente; clicar de novo no mesmo campo inverte o sentido. */
export function TabelaUsuarios({
  usuarios,
  cursos,
  meuId,
}: {
  usuarios: Usuario[];
  cursos: CursoOpcao[];
  meuId: string;
}) {
  const [campo, setCampo] = useState<Campo>("nome");
  const [dir, setDir] = useState<Dir>("asc");

  function ordenarPor(c: Campo) {
    if (c === campo) {
      setDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setCampo(c);
      setDir("asc");
    }
  }

  const nomeCurso = useMemo(() => {
    const mapa = new Map(cursos.map((c) => [c.id, c.nome]));
    return (id: string | null) => (id ? (mapa.get(id) ?? "") : "");
  }, [cursos]);

  const ordenados = useMemo(() => {
    const sinal = dir === "asc" ? 1 : -1;
    const cmp = (a: string, b: string) => a.localeCompare(b, "pt-BR");
    return [...usuarios].sort((a, b) => {
      switch (campo) {
        case "email":
          return sinal * cmp(a.email, b.email);
        case "papel":
          return sinal * cmp(a.papel, b.papel);
        case "curso":
          return sinal * cmp(nomeCurso(a.cursoId), nomeCurso(b.cursoId));
        case "situacao":
          return (
            sinal *
            cmp(
              a.ativo ? "ativo" : "desativado",
              b.ativo ? "ativo" : "desativado",
            )
          );
        default:
          return sinal * cmp(a.nome, b.nome);
      }
    });
  }, [usuarios, campo, dir, nomeCurso]);

  return (
    <div className="overflow-x-auto rounded-lg border border-ufsj-gray/30 bg-card shadow-sm">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-ufsj-gray/20 text-left text-xs uppercase tracking-wide text-ufsj-gray">
            <th className="px-4 py-3 font-semibold">
              <BotaoOrdenacao
                ativo={campo === "nome"}
                dir={dir}
                onClick={() => ordenarPor("nome")}
              >
                Nome
              </BotaoOrdenacao>
            </th>
            <th className="px-4 py-3 font-semibold">
              <BotaoOrdenacao
                ativo={campo === "email"}
                dir={dir}
                onClick={() => ordenarPor("email")}
              >
                Email
              </BotaoOrdenacao>
            </th>
            <th className="px-4 py-3 font-semibold">
              <BotaoOrdenacao
                ativo={campo === "papel"}
                dir={dir}
                onClick={() => ordenarPor("papel")}
              >
                Papel
              </BotaoOrdenacao>
            </th>
            <th className="px-4 py-3 font-semibold">
              <BotaoOrdenacao
                ativo={campo === "curso"}
                dir={dir}
                onClick={() => ordenarPor("curso")}
              >
                Curso
              </BotaoOrdenacao>
            </th>
            <th className="px-4 py-3 font-semibold">
              <BotaoOrdenacao
                ativo={campo === "situacao"}
                dir={dir}
                onClick={() => ordenarPor("situacao")}
              >
                Situação
              </BotaoOrdenacao>
            </th>
            <th className="px-4 py-3" />
          </tr>
        </thead>
        <tbody className="divide-y divide-ufsj-gray/15">
          {ordenados.map((u) => (
            <LinhaUsuario
              key={u.id}
              usuario={u}
              cursos={cursos}
              souEu={u.id === meuId}
            />
          ))}
          {usuarios.length === 0 && (
            <tr>
              <td colSpan={6} className="px-4 py-6 text-center text-ufsj-gray">
                Nenhum usuário cadastrado.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
