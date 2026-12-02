import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, tables } from "@/db";
import type { PapelUsuario } from "@/db/schema";
import { COOKIE_SESSAO, verificarTokenSessao } from "@/lib/sessao";

export type UsuarioSessao = {
  id: string;
  nome: string;
  email: string;
  papel: PapelUsuario;
  /** Curso da coordenação; NULL = SIGRA (todos os cursos). */
  cursoId: string | null;
};

/** Hierarquia de VISUALIZAÇÃO: cada nível enxerga o que o anterior enxerga. */
const NIVEL: Record<PapelUsuario, number> = {
  visualizacao: 1,
  colegiado: 1,
  coordenacao: 2,
  admin: 3,
};

export function temPapel(papel: PapelUsuario, minimo: PapelUsuario): boolean {
  return NIVEL[papel] >= NIVEL[minimo];
}

export const ROTULO_PAPEL: Record<PapelUsuario, string> = {
  visualizacao: "visualização",
  colegiado: "colegiado",
  coordenacao: "coordenação",
  admin: "admin",
};

/**
 * Checagem SEGURA da sessão: valida o cookie e confirma no banco que o
 * usuário ainda existe e está ativo. Memoizada por render pass (React cache).
 */
export const getUsuarioSessao = cache(
  async (): Promise<UsuarioSessao | null> => {
    const token = (await cookies()).get(COOKIE_SESSAO)?.value;
    const usuarioId = await verificarTokenSessao(token);
    if (!usuarioId) return null;

    const [u] = await db
      .select({
        id: tables.usuario.id,
        nome: tables.usuario.nome,
        email: tables.usuario.email,
        papel: tables.usuario.papel,
        cursoId: tables.usuario.cursoId,
        ativo: tables.usuario.ativo,
      })
      .from(tables.usuario)
      .where(eq(tables.usuario.id, usuarioId));
    if (!u || !u.ativo) return null;

    return {
      id: u.id,
      nome: u.nome,
      email: u.email,
      papel: u.papel,
      cursoId: u.cursoId,
    };
  },
);

/** Coordenação SIGRA: vê e edita todos os cursos. */
export function ehSigra(u: UsuarioSessao): boolean {
  return u.papel === "coordenacao" && u.cursoId === null;
}

/** O usuário pode alterar dados do curso informado? */
export function podeEditarCurso(u: UsuarioSessao, cursoId: string): boolean {
  if (u.papel === "admin") return true;
  if (u.papel !== "coordenacao") return false;
  return u.cursoId === null || u.cursoId === cursoId;
}

/**
 * Dados sensíveis de discentes (páginas /alunos e /inscricoes-periodicas):
 * vedados aos papéis somente-leitura ("visualização" e "colegiado").
 */
export function podeVerDadosSensiveis(u: UsuarioSessao): boolean {
  return temPapel(u.papel, "coordenacao");
}

/**
 * Conveniência para as pages: o usuário logado pode usar o modo edição
 * no curso informado?
 */
export async function podeUsarModoEdicaoCurso(
  cursoId: string,
): Promise<boolean> {
  const usuario = await getUsuarioSessao();
  return usuario !== null && podeEditarCurso(usuario, cursoId);
}

/**
 * Conveniência para /inscricoes-periodicas: o usuário logado pode excluir
 * solicitações? Exige o papel mais alto ("admin"), já que a exclusão é
 * destrutiva e definitiva.
 */
export async function podeExcluirSolicitacoes(): Promise<boolean> {
  const usuario = await getUsuarioSessao();
  return usuario !== null && temPapel(usuario.papel, "admin");
}

/**
 * Exige sessão válida com papel mínimo. Sem sessão → redireciona ao /login;
 * papel insuficiente → lança (as UIs escondem essas ações, então só chega
 * aqui quem contorna a interface).
 */
export async function exigirUsuario(
  minimo: PapelUsuario = "visualizacao",
): Promise<UsuarioSessao> {
  const usuario = await getUsuarioSessao();
  if (!usuario) redirect("/login");
  if (!temPapel(usuario.papel, minimo)) {
    throw new Error(
      `ação restrita ao papel "${ROTULO_PAPEL[minimo]}" ou superior`,
    );
  }
  return usuario;
}

/**
 * Exige sessão de quem pode ALTERAR o curso informado: admin, coordenação
 * SIGRA ou coordenação do próprio curso.
 */
export async function exigirEdicaoCurso(
  cursoId: string,
): Promise<UsuarioSessao> {
  const usuario = await exigirUsuario();
  if (!podeEditarCurso(usuario, cursoId)) {
    throw new Error("ação restrita à coordenação deste curso");
  }
  return usuario;
}

/** Exige acesso a dados sensíveis de discentes (coordenação ou superior). */
export async function exigirDadosSensiveis(): Promise<UsuarioSessao> {
  return exigirUsuario("coordenacao");
}
