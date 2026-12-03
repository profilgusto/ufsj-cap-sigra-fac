"use server";

import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, tables } from "@/db";
import { exigirUsuario } from "@/lib/auth";

export type FeedbackState = { error?: string; ok?: boolean } | undefined;

const MAX_MENSAGEM = 4000;
const MAX_NOTA = 4000;

/** Corta campos de contexto vindos do navegador (não confiáveis). */
const curto = (max: number) => z.string().trim().max(max).catch("");

const envioSchema = z.object({
  mensagem: z
    .string()
    .trim()
    .min(5, "Descreva um pouco mais o que aconteceu ou o que você deseja.")
    .max(MAX_MENSAGEM, `Máximo de ${MAX_MENSAGEM} caracteres.`),
  pagina: curto(500),
  viewport: curto(30),
  tela: curto(30),
  tema: curto(10),
  idioma: curto(20),
  fusoHorario: curto(60),
});

/** Registra um feedback do usuário logado, com o contexto para depuração. */
export async function enviarFeedback(
  _prev: FeedbackState,
  formData: FormData,
): Promise<FeedbackState> {
  const usuario = await exigirUsuario();
  const parsed = envioSchema.safeParse({
    mensagem: formData.get("mensagem"),
    pagina: formData.get("pagina"),
    viewport: formData.get("viewport"),
    tela: formData.get("tela"),
    tema: formData.get("tema"),
    idioma: formData.get("idioma"),
    fusoHorario: formData.get("fusoHorario"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { mensagem, pagina, ...cliente } = parsed.data;

  let cursoNome: string | null = null;
  if (usuario.cursoId) {
    const [c] = await db
      .select({ nome: tables.curso.nome })
      .from(tables.curso)
      .where(eq(tables.curso.id, usuario.cursoId));
    cursoNome = c?.nome ?? null;
  }

  const userAgent = (await headers()).get("user-agent")?.slice(0, 400) ?? "";
  const contexto: Record<string, string> = { userAgent };
  for (const [k, v] of Object.entries(cliente)) if (v) contexto[k] = v;

  await db.insert(tables.feedback).values({
    mensagem,
    usuarioId: usuario.id,
    usuarioNome: usuario.nome,
    usuarioEmail: usuario.email,
    usuarioPapel: usuario.papel,
    cursoNome,
    pagina: pagina || "(desconhecida)",
    contexto,
  });

  revalidatePath("/feedbacks");
  return { ok: true };
}

const statusSchema = z.enum(["recebido", "em_tratamento", "finalizado"]);

/** Salva o estado e a nota pessoal de um feedback (admin). */
export async function salvarFeedback(
  id: string,
  status: string,
  nota: string,
): Promise<{ error?: string }> {
  await exigirUsuario("admin");
  const parsedStatus = statusSchema.safeParse(status);
  if (!z.string().uuid().safeParse(id).success || !parsedStatus.success) {
    return { error: "dados inválidos" };
  }
  const texto = nota.trim();
  if (texto.length > MAX_NOTA) {
    return { error: `Máximo de ${MAX_NOTA} caracteres.` };
  }
  await db
    .update(tables.feedback)
    .set({
      status: parsedStatus.data,
      nota: texto || null,
      atualizadoEm: new Date(),
    })
    .where(eq(tables.feedback.id, id));
  revalidatePath("/feedbacks");
  return {};
}
