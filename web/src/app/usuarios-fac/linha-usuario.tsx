"use client";

import type { PapelUsuario } from "@/db/schema";
import { CelulaEditavel, ROTULO_PAPEL_UI } from "./celula-editavel";
import {
  useApagarUsuarios,
  useEdicaoUsuarios,
  useEnviarLinkUsuarios,
} from "./usuarios-cadastro";

export type CursoOpcao = { id: string; nome: string };

export type Usuario = {
  id: string;
  nome: string;
  email: string;
  papel: PapelUsuario;
  cursoId: string | null;
  ativo: boolean;
};

/**
 * Linha da tabela de usuários. Por padrão tudo é somente leitura. No modo
 * "Editar", Nome, Papel, Curso (só coordenação e colegiado; admin e sigra
 * veem todos) e Situação viram editáveis ao clicar; nos modos "Apagar" (vermelho) e "Enviar link
 * de senha" (azul), a linha inteira é clicável e pede confirmação. A própria
 * conta não pode mudar de papel/situação nem ser excluída (anti-lockout,
 * também validado no servidor).
 */
export function LinhaUsuario({
  usuario,
  cursos,
  souEu,
  nomeCurso,
  onApagar,
  onEnviarLink,
}: {
  usuario: Usuario;
  cursos: CursoOpcao[];
  souEu: boolean;
  /** Nome do curso do usuário ("" se não tem). */
  nomeCurso: string;
  onApagar: (u: Usuario) => void;
  onEnviarLink: (u: Usuario) => void;
}) {
  const editando = useEdicaoUsuarios();
  const apagando = useApagarUsuarios();
  const enviando = useEnviarLinkUsuarios();

  const apagavel = apagando && !souEu;

  return (
    <tr
      onClick={
        apagavel
          ? () => onApagar(usuario)
          : enviando
            ? () => onEnviarLink(usuario)
            : undefined
      }
      title={apagando && souEu ? "Você não pode excluir a própria conta" : undefined}
      className={`align-top ${usuario.ativo ? "" : "opacity-60"} ${
        apagavel ? "cursor-pointer hover:bg-ufsj-red/15" : ""
      } ${enviando ? "cursor-pointer hover:bg-blue-500/15" : ""}`}
    >
      <td className="px-4 py-3 font-medium">
        {editando ? (
          <CelulaEditavel usuario={usuario} campo="nome" cursos={cursos} />
        ) : (
          usuario.nome
        )}
        {souEu && <span className="ml-2 text-xs text-ufsj-gray">(você)</span>}
      </td>
      <td data-label="E-mail" className="px-4 py-3 text-ufsj-gray">{usuario.email}</td>
      <td data-label="Papel" className="px-4 py-3">
        {editando && !souEu ? (
          <CelulaEditavel usuario={usuario} campo="papel" cursos={cursos} />
        ) : (
          ROTULO_PAPEL_UI[usuario.papel]
        )}
      </td>
      <td data-label="Curso" className="px-4 py-3">
        {usuario.papel === "coordenacao" || usuario.papel === "colegiado" ? (
          editando ? (
            <CelulaEditavel usuario={usuario} campo="curso" cursos={cursos} />
          ) : (
            nomeCurso
          )
        ) : (
          <span className="text-ufsj-gray">todos</span>
        )}
      </td>
      <td data-label="Situação" className="px-4 py-3">
        {editando && !souEu ? (
          <CelulaEditavel usuario={usuario} campo="situacao" cursos={cursos} />
        ) : usuario.ativo ? (
          "ativo"
        ) : (
          "desativado"
        )}
      </td>
    </tr>
  );
}
