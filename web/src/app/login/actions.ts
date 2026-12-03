"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db, tables } from "@/db";
import {
  ERRO_LIMITE,
  excedeuLimite,
  ipCliente,
  limparTentativas,
  registrarTentativa,
} from "@/lib/limite-acesso";
import { hashSenha, verificarSenha } from "@/lib/senha";
import { criarSessao, encerrarSessao } from "@/lib/sessao";

/** `email` volta no estado para repovoar o campo (o form reseta após a action). */
export type LoginFormState = { error?: string; email?: string } | undefined;

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("e-mail inválido"),
  senha: z.string().min(1, "informe a senha"),
});

/** Destinos permitidos após o login: apenas caminhos internos da app. */
function destinoSeguro(voltar: unknown): string {
  // Barra invertida e caracteres de controle (tab, CR, LF…) são normalizados
  // por alguns navegadores ("/\evil.com" vira "//evil.com"): rejeitar.
  if (
    typeof voltar !== "string" ||
    !voltar.startsWith("/") ||
    voltar.startsWith("//") ||
    /[\\\u0000-\u001f\u007f]/.test(voltar)
  ) {
    return "/inicio";
  }
  return voltar;
}

const HASH_FALSO = hashSenha("senha-inexistente-para-equalizar-o-tempo");

export async function entrar(
  _prev: LoginFormState,
  formData: FormData,
): Promise<LoginFormState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    senha: formData.get("senha"),
  });
  const emailDigitado = String(formData.get("email") ?? "");
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message, email: emailDigitado };
  }

  // Trava de força bruta ANTES de conferir a senha: nada de gastar scrypt (e
  // de dar sinal de tempo) com quem já estourou o limite da janela.
  const ip = await ipCliente();
  if (await excedeuLimite("login", parsed.data.email, ip)) {
    return { error: ERRO_LIMITE, email: emailDigitado };
  }

  const [u] = await db
    .select()
    .from(tables.usuario)
    .where(eq(tables.usuario.email, parsed.data.email));

  // Mensagem única para email inexistente, senha errada ou conta desativada:
  // não revelar qual foi o caso.
  // Sem usuário, confere contra um hash descartável: o scrypt roda de todo
  // jeito e o tempo de resposta não revela se o e-mail tem conta.
  const senhaOk = verificarSenha(
    parsed.data.senha,
    u?.senhaHash ?? HASH_FALSO,
  );
  if (!u || !u.ativo || !senhaOk) {
    await registrarTentativa("login", parsed.data.email, ip);
    return { error: "e-mail ou senha incorretos", email: emailDigitado };
  }

  // Entrou: o contador do email zera para não punir quem só errou a digitação.
  await limparTentativas("login", parsed.data.email);
  await criarSessao(u.id, u.senhaHash);
  redirect(destinoSeguro(formData.get("voltar")));
}

export async function sair() {
  await encerrarSessao();
  redirect("/");
}

/** Sair a partir do portal público: volta para a home em vez de ir ao login. */
export async function sairDoPortal() {
  await encerrarSessao();
  redirect("/");
}
