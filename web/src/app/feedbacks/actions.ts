"use server";

import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, tables } from "@/db";
import { exigirUsuario } from "@/lib/auth";
import type { PapelUsuario } from "@/db/schema";
import { verificarTokenEdicao } from "@/lib/token";
import {
  excedeuLimite,
  ipCliente,
  registrarTentativa,
} from "@/lib/limite-acesso";

export type FeedbackState = { error?: string; ok?: boolean } | undefined;

const MSG_LIMITE =
  "Muitos envios em pouco tempo. Aguarde alguns minutos e tente novamente.";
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

  const ip = await ipCliente();
  if (await excedeuLimite("feedback", usuario.email, ip)) {
    return { error: MSG_LIMITE };
  }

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
  await registrarTentativa("feedback", usuario.email, ip);

  revalidatePath("/feedbacks");
  return { ok: true };
}

/**
 * Feedback enviado de dentro do link de edição do plano de ensino: o docente
 * não tem sessão, então a identidade vem do token (professor + oferta), nunca
 * do cliente. O papel é gravado como "docente" (a coluna é texto livre).
 */
export async function enviarFeedbackDocente(
  token: string,
  _prev: FeedbackState,
  formData: FormData,
): Promise<FeedbackState> {
  const auth = await verificarTokenEdicao(token);
  if (!auth) return { error: "Link inválido ou expirado." };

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
  // `pagina` do cliente é descartada: conteria o token na URL.
  const { mensagem, pagina: _pagina, ...cliente } = parsed.data;

  const [prof] = await db
    .select({ nome: tables.professor.nome, email: tables.professor.email })
    .from(tables.professor)
    .where(eq(tables.professor.id, auth.professorId));
  if (!prof) return { error: "Link inválido ou expirado." };

  const ip = await ipCliente();
  if (await excedeuLimite("feedback", prof.email, ip)) {
    return { error: MSG_LIMITE };
  }

  const [info] = await db
    .select({
      curso: tables.curso.nome,
      disciplina: tables.disciplina.componenteCurricular,
    })
    .from(tables.oferta)
    .innerJoin(tables.disciplina, eq(tables.oferta.disciplinaId, tables.disciplina.id))
    .innerJoin(tables.semestre, eq(tables.oferta.semestreId, tables.semestre.id))
    .innerJoin(tables.curso, eq(tables.semestre.cursoId, tables.curso.id))
    .where(eq(tables.oferta.id, auth.ofertaId));

  const userAgent = (await headers()).get("user-agent")?.slice(0, 400) ?? "";
  const contexto: Record<string, string> = { userAgent };
  for (const [k, v] of Object.entries(cliente)) if (v) contexto[k] = v;
  contexto.ofertaId = auth.ofertaId;
  if (info?.disciplina) contexto.disciplina = info.disciplina;

  await db.insert(tables.feedback).values({
    mensagem,
    usuarioId: null,
    usuarioNome: prof.nome,
    usuarioEmail: prof.email,
    usuarioPapel: "docente" as unknown as PapelUsuario,
    cursoNome: info?.curso ?? null,
    // O token é um segredo do link: nunca vai para o registro.
    pagina: "/editar-plano-ensino (link do docente)",
    contexto,
  });
  await registrarTentativa("feedback", prof.email, ip);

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
