import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, tables } from "@/db";
import type { PapelUsuario } from "@/db/schema";
import { referenciaSenha } from "@/lib/senha";
import { COOKIE_SESSAO, lerTokenSessao } from "@/lib/sessao";

export type UsuarioSessao = {
  id: string;
  nome: string;
  email: string;
  papel: PapelUsuario;
  /** Curso da coordenação; NULL = SIGRA (todos os cursos). */
  cursoId: string | null;
};

/**
 * Hierarquia de papéis: cada nível pode fazer o que o anterior faz.
 * (O escopo de CURSO é outra dimensão — ver `podeAcessarCurso`.)
 */
const NIVEL: Record<PapelUsuario, number> = {
  colegiado: 1,
  coordenacao: 2,
  sigra: 3,
  admin: 4,
};

export function temPapel(papel: PapelUsuario, minimo: PapelUsuario): boolean {
  return NIVEL[papel] >= NIVEL[minimo];
}

export const ROTULO_PAPEL: Record<PapelUsuario, string> = {
  colegiado: "colegiado",
  coordenacao: "coordenação",
  sigra: "sigra",
  admin: "admin",
};

/**
 * Checagem SEGURA da sessão: valida o cookie e confirma no banco que o
 * usuário ainda existe e está ativo. Memoizada por render pass (React cache).
 */
export const getUsuarioSessao = cache(
  async (): Promise<UsuarioSessao | null> => {
    const token = (await cookies()).get(COOKIE_SESSAO)?.value;
    const sessao = await lerTokenSessao(token);
    if (!sessao) return null;
    const usuarioId = sessao.usuarioId;

    const [u] = await db
      .select({
        id: tables.usuario.id,
        nome: tables.usuario.nome,
        email: tables.usuario.email,
        papel: tables.usuario.papel,
        cursoId: tables.usuario.cursoId,
        ativo: tables.usuario.ativo,
        senhaHash: tables.usuario.senhaHash,
      })
      .from(tables.usuario)
      .where(eq(tables.usuario.id, usuarioId));
    if (!u || !u.ativo) return null;
    // Senha trocada depois da emissão do cookie: a sessão deixa de valer.
    if (sessao.ref !== referenciaSenha(u.senhaHash)) return null;

    return {
      id: u.id,
      nome: u.nome,
      email: u.email,
      papel: u.papel,
      cursoId: u.cursoId,
    };
  },
);

/** SIGRA: papel próprio, com acesso (leitura e escrita) a todos os cursos. */
export function ehSigra(u: UsuarioSessao): boolean {
  return u.papel === "sigra";
}

/**
 * Enxerga todos os cursos (admin e SIGRA)? Coordenação e colegiado ficam
 * presos ao próprio curso — e por isso nem veem o seletor de curso.
 */
export function temAcessoTodosCursos(u: UsuarioSessao): boolean {
  return u.papel === "admin" || u.papel === "sigra";
}

/** O usuário pode LER dados do curso informado? */
export function podeAcessarCurso(u: UsuarioSessao, cursoId: string): boolean {
  if (temAcessoTodosCursos(u)) return true;
  return u.cursoId !== null && u.cursoId === cursoId;
}

/** O usuário pode alterar dados do curso informado? */
export function podeEditarCurso(u: UsuarioSessao, cursoId: string): boolean {
  if (u.papel === "colegiado") return false;
  return podeAcessarCurso(u, cursoId);
}

/**
 * Pode APAGAR disciplinas do curso informado? Mais restrito que editar: admin,
 * SIGRA e a coordenação do próprio curso (colegiado não). Só o admin apaga
 * qualquer disciplina; SIGRA e coordenação apagam apenas optativas
 * (ver `apagaApenasOptativas`).
 */
export function podeApagarDisciplinas(
  u: UsuarioSessao,
  cursoId: string,
): boolean {
  if (u.papel === "admin" || u.papel === "sigra") return true;
  return (
    u.papel === "coordenacao" && u.cursoId !== null && u.cursoId === cursoId
  );
}

/** O usuário só pode apagar disciplinas optativas (todos, exceto o admin)? */
export function apagaApenasOptativas(u: UsuarioSessao): boolean {
  return u.papel !== "admin";
}

/**
 * Usa as ferramentas (Planos de Ensino, Inscrição Periódica)? Admin, SIGRA e
 * coordenação; o colegiado só lê os cards de "Dados" do /inicio.
 */
export function podeUsarFerramentas(u: UsuarioSessao): boolean {
  return temPapel(u.papel, "coordenacao");
}

/**
 * Vê a página de Alunos (dados pessoais de discentes)? Coordenação, SIGRA e
 * admin; o colegiado não.
 */
export function podeVerAlunos(u: UsuarioSessao): boolean {
  return temPapel(u.papel, "coordenacao");
}

/**
 * Pode ler o resultado de uma ferramenta (ex.: PDFs de planos de ensino) do
 * curso informado? Usado pelas rotas de download.
 */
export function podeLerFerramentaDoCurso(
  u: UsuarioSessao,
  cursoId: string,
): boolean {
  return podeUsarFerramentas(u) && podeAcessarCurso(u, cursoId);
}

/**
 * Pode REVISAR os planos de ensino do curso (abrir o modal de revisão, devolver
 * ao docente ou marcar como válido)? Quem edita o curso (admin, SIGRA,
 * coordenação) e também o colegiado do PRÓPRIO curso — é a única escrita que
 * ele tem, e só sobre planos à espera de revisão (ver as actions).
 */
export function podeRevisarPlanosDoCurso(
  u: UsuarioSessao,
  cursoId: string,
): boolean {
  return podeAcessarCurso(u, cursoId);
}

/** Exige sessão de quem pode revisar os planos do curso informado. */
export async function exigirRevisaoCurso(
  cursoId: string,
): Promise<UsuarioSessao> {
  const usuario = await exigirUsuario();
  if (!podeRevisarPlanosDoCurso(usuario, cursoId)) {
    throw new Error("ação restrita aos membros deste curso");
  }
  return usuario;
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
  minimo: PapelUsuario = "colegiado",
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
 * Exige sessão de quem pode ALTERAR o curso informado: admin, SIGRA ou
 * coordenação do próprio curso.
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
