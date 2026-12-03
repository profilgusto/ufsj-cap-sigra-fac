"use server";

import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, tables } from "@/db";
import type { PapelUsuario } from "@/db/schema";
import { exigirUsuario, ROTULO_PAPEL } from "@/lib/auth";
import { isUniqueViolation } from "@/lib/db-errors";
import { registrarEvento } from "@/lib/log";
import { sincronizarCoordenadores } from "@/lib/cursos";
import { enviarLinkSenha } from "@/lib/mailer";
import { hashSenha } from "@/lib/senha";
import { criarTokenRedefinicaoSenha, urlRedefinicaoSenha } from "@/lib/token";

const papelSchema = z.enum(["colegiado", "coordenacao", "sigra", "admin"]);

/** Coordenação e colegiado são presos a um curso; SIGRA e admin veem todos. */
function exigeCurso(papel: PapelUsuario): boolean {
  return papel === "coordenacao" || papel === "colegiado";
}

const usuarioSchema = z
  .object({
    nome: z.string().trim().min(3, "nome muito curto"),
    email: z.string().trim().toLowerCase().email("e-mail inválido"),
    papel: papelSchema,
    cursoId: z.string().uuid().nullable(),
  })
  .refine((d) => !exigeCurso(d.papel) || d.cursoId, {
    message: "informe o curso da coordenação/colegiado",
    path: ["cursoId"],
  });

/**
 * `cursoId` só faz sentido para coordenação e colegiado (obrigatório);
 * SIGRA e admin têm sempre NULL. O form manda "" quando não há curso.
 */
function normalizarCurso(papel: PapelUsuario, cursoId: string | null) {
  return exigeCurso(papel) ? cursoId : null;
}

/** Rótulo do vínculo de curso para as descrições da auditoria. */
async function rotuloCurso(
  papel: PapelUsuario,
  cursoId: string | null,
): Promise<string> {
  if (papel === "sigra") return " (todos os cursos)";
  if (!exigeCurso(papel) || !cursoId) return "";
  const [c] = await db
    .select({ nome: tables.curso.nome })
    .from(tables.curso)
    .where(eq(tables.curso.id, cursoId));
  return c ? ` (${c.nome})` : "";
}

export type UsuarioFormState = { error?: string; ok?: string } | undefined;

/**
 * Cadastra um usuário (admin). A senha inicial é aleatória e inutilizável:
 * o acesso começa pelo link de definição de senha enviado por email (24h).
 */
export async function criarUsuario(
  _prev: UsuarioFormState,
  formData: FormData,
): Promise<UsuarioFormState> {
  const admin = await exigirUsuario("admin");
  const parsed = usuarioSchema.safeParse({
    nome: formData.get("nome"),
    email: formData.get("email"),
    papel: formData.get("papel"),
    cursoId: String(formData.get("cursoId") ?? "") || null,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }
  const cursoId = normalizarCurso(parsed.data.papel, parsed.data.cursoId);

  let novo;
  try {
    [novo] = await db
      .insert(tables.usuario)
      .values({
        ...parsed.data,
        cursoId,
        senhaHash: hashSenha(randomUUID()),
      })
      .returning();
  } catch (e) {
    if (isUniqueViolation(e)) return { error: "e-mail já cadastrado" };
    throw e;
  }

  const token = await criarTokenRedefinicaoSenha(novo, "24h");
  await enviarLinkSenha({
    para: novo.email,
    nome: novo.nome,
    url: urlRedefinicaoSenha(token),
    convite: true,
  });

  await sincronizarCoordenadores();
  await registrarEvento({
    acao: "usuario.criado",
    entidade: "usuario",
    entidadeId: novo.id,
    descricao: `Usuário cadastrado: ${novo.nome} (${novo.email}), papel ${ROTULO_PAPEL[novo.papel]}${await rotuloCurso(novo.papel, novo.cursoId)}`,
    ator: admin.nome,
    dados: {
      nome: novo.nome,
      email: novo.email,
      papel: novo.papel,
      cursoId: novo.cursoId,
    },
  });
  revalidatePath("/usuarios-fac");
  return { ok: `convite enviado para ${novo.email}` };
}

/** Atualiza nome/papel/curso/ativo de um usuário (admin). */
export async function atualizarUsuario(
  id: string,
  dados: {
    nome: string;
    papel: PapelUsuario;
    cursoId: string | null;
    ativo: boolean;
  },
): Promise<UsuarioFormState> {
  const admin = await exigirUsuario("admin");
  const parsed = z
    .object({
      nome: z.string().trim().min(3, "nome muito curto"),
      papel: papelSchema,
      cursoId: z.string().uuid().nullable(),
      ativo: z.boolean(),
    })
    .refine((d) => !exigeCurso(d.papel) || d.cursoId, {
      message: "informe o curso da coordenação/colegiado",
      path: ["cursoId"],
    })
    .safeParse(dados);
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  // Anti-lockout: o admin não rebaixa nem desativa a própria conta.
  if (id === admin.id && (parsed.data.papel !== "admin" || !parsed.data.ativo)) {
    return { error: "você não pode rebaixar ou desativar a própria conta" };
  }

  const [u] = await db
    .update(tables.usuario)
    .set({
      ...parsed.data,
      cursoId: normalizarCurso(parsed.data.papel, parsed.data.cursoId),
    })
    .where(eq(tables.usuario.id, id))
    .returning();
  if (!u) return { error: "usuário não encontrado" };

  await sincronizarCoordenadores();
  await registrarEvento({
    acao: "usuario.atualizado",
    entidade: "usuario",
    entidadeId: id,
    descricao: `Usuário atualizado: ${u.nome} (${u.email}), papel ${ROTULO_PAPEL[u.papel]}${await rotuloCurso(u.papel, u.cursoId)}${u.ativo ? "" : ", desativado"}`,
    ator: admin.nome,
    dados: { nome: u.nome, papel: u.papel, cursoId: u.cursoId, ativo: u.ativo },
  });
  revalidatePath("/usuarios-fac");
  return {};
}

/**
 * Exclui definitivamente a conta de um usuário (admin). O próprio admin não
 * pode excluir a própria conta (anti-lockout).
 */
export async function excluirUsuario(id: string): Promise<UsuarioFormState> {
  const admin = await exigirUsuario("admin");
  if (id === admin.id) {
    return { error: "você não pode excluir a própria conta" };
  }

  const [u] = await db
    .delete(tables.usuario)
    .where(eq(tables.usuario.id, id))
    .returning();
  if (!u) return { error: "usuário não encontrado" };

  await sincronizarCoordenadores();
  await registrarEvento({
    acao: "usuario.removido",
    entidade: "usuario",
    entidadeId: id,
    descricao: `Usuário excluído: ${u.nome} (${u.email})`,
    ator: admin.nome,
    dados: { nome: u.nome, email: u.email, papel: u.papel },
  });
  revalidatePath("/usuarios-fac");
  return {};
}

/** Reenvia o link de definição/redefinição de senha (admin). */
export async function reenviarLinkSenha(id: string): Promise<UsuarioFormState> {
  await exigirUsuario("admin");
  const [u] = await db
    .select()
    .from(tables.usuario)
    .where(eq(tables.usuario.id, id));
  if (!u) return { error: "usuário não encontrado" };
  if (!u.ativo) return { error: "conta desativada" };

  const token = await criarTokenRedefinicaoSenha(u, "24h");
  await enviarLinkSenha({
    para: u.email,
    nome: u.nome,
    url: urlRedefinicaoSenha(token),
    convite: true,
  });
  return { ok: `link enviado para ${u.email}` };
}

/**
 * Aceita um pedido de cadastro (admin): cria o usuário com o papel pedido
 * (coordenação/colegiado com curso, ou SIGRA) e envia o convite de senha.
 */
export async function aceitarCadastro(id: string): Promise<UsuarioFormState> {
  const admin = await exigirUsuario("admin");
  const [s] = await db
    .select()
    .from(tables.solicitacaoCadastro)
    .where(eq(tables.solicitacaoCadastro.id, id));
  if (!s || s.status !== "pendente") {
    return { error: "solicitação não está mais pendente" };
  }

  let novo;
  try {
    [novo] = await db
      .insert(tables.usuario)
      .values({
        nome: s.nome,
        email: s.email,
        papel: s.papel,
        cursoId: s.cursoId,
        senhaHash: hashSenha(randomUUID()),
      })
      .returning();
  } catch (e) {
    if (isUniqueViolation(e)) return { error: "já existe uma conta com este e-mail" };
    throw e;
  }

  await db
    .update(tables.solicitacaoCadastro)
    .set({ status: "aceita", decididoEm: new Date(), decididoPor: admin.nome })
    .where(eq(tables.solicitacaoCadastro.id, id));

  const token = await criarTokenRedefinicaoSenha(novo, "24h");
  await enviarLinkSenha({
    para: novo.email,
    nome: novo.nome,
    url: urlRedefinicaoSenha(token),
    convite: true,
  });

  await sincronizarCoordenadores();
  await registrarEvento({
    acao: "usuario.cadastro_aceito",
    entidade: "usuario",
    entidadeId: novo.id,
    descricao: `Cadastro aceito: ${novo.nome} (${novo.email}), papel ${ROTULO_PAPEL[novo.papel]}${await rotuloCurso(novo.papel, novo.cursoId)}`,
    ator: admin.nome,
    cursoId: novo.cursoId,
    dados: { solicitacaoId: id, email: novo.email, cursoId: novo.cursoId },
  });
  revalidatePath("/usuarios-fac");
  return { ok: `convite enviado para ${novo.email}` };
}

/** Rejeita um pedido de cadastro (admin). */
export async function rejeitarCadastro(id: string): Promise<UsuarioFormState> {
  const admin = await exigirUsuario("admin");
  const [s] = await db
    .update(tables.solicitacaoCadastro)
    .set({ status: "rejeitada", decididoEm: new Date(), decididoPor: admin.nome })
    .where(
      and(
        eq(tables.solicitacaoCadastro.id, id),
        eq(tables.solicitacaoCadastro.status, "pendente"),
      ),
    )
    .returning();
  if (!s) return { error: "solicitação não está mais pendente" };

  await registrarEvento({
    acao: "usuario.cadastro_rejeitado",
    entidade: "usuario",
    entidadeId: s.id,
    descricao: `Cadastro rejeitado: ${s.nome} (${s.email})`,
    ator: admin.nome,
    cursoId: s.cursoId,
    dados: { solicitacaoId: s.id, email: s.email },
  });
  revalidatePath("/usuarios-fac");
  return {};
}
