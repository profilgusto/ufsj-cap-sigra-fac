"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db, tables } from "@/db";
import { registrarEvento } from "@/lib/log";
import { hashSenha } from "@/lib/senha";
import { verificarTokenRedefinicaoSenha } from "@/lib/token";

export type RedefinirSenhaFormState = { error?: string } | undefined;

const schema = z
  .object({
    senha: z.string().min(8, "a senha deve ter pelo menos 8 caracteres"),
    confirmacao: z.string(),
  })
  .refine((d) => d.senha === d.confirmacao, {
    message: "as senhas não conferem",
  });

export async function redefinirSenha(
  token: string,
  _prev: RedefinirSenhaFormState,
  formData: FormData,
): Promise<RedefinirSenhaFormState> {
  const parsed = schema.safeParse({
    senha: formData.get("senha"),
    confirmacao: formData.get("confirmacao"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const usuarioId = await verificarTokenRedefinicaoSenha(token);
  if (!usuarioId) {
    return { error: "link inválido ou expirado — solicite um novo" };
  }

  const [u] = await db
    .update(tables.usuario)
    .set({ senhaHash: hashSenha(parsed.data.senha) })
    .where(eq(tables.usuario.id, usuarioId))
    .returning({ nome: tables.usuario.nome, email: tables.usuario.email });

  await registrarEvento({
    acao: "usuario.senha_redefinida",
    entidade: "usuario",
    entidadeId: usuarioId,
    descricao: `Senha redefinida: ${u.nome} (${u.email})`,
    ator: u.nome,
  });

  redirect("/login?redefinida=1");
}
