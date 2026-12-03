"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, tables } from "@/db";
import {
  excedeuLimite,
  ipCliente,
  registrarTentativa,
} from "@/lib/limite-acesso";
import { enviarLinkSenha } from "@/lib/mailer";
import { criarTokenRedefinicaoSenha, urlRedefinicaoSenha } from "@/lib/token";

export type EsqueciSenhaFormState =
  | { enviado?: boolean; error?: string }
  | undefined;

export async function solicitarRedefinicao(
  _prev: EsqueciSenhaFormState,
  formData: FormData,
): Promise<EsqueciSenhaFormState> {
  const parsed = z
    .string()
    .trim()
    .toLowerCase()
    .email("e-mail inválido")
    .safeParse(formData.get("email"));
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  // Teto de disparos por email/IP na janela. Estourado, a resposta continua
  // sendo a de sucesso e apenas não se envia nada: avisar do bloqueio seria um
  // sinal a mais sobre o endereço, e o que se quer conter aqui é justamente o
  // uso do formulário como bomba de emails contra uma caixa conhecida.
  const ip = await ipCliente();
  if (await excedeuLimite("reset_senha", parsed.data, ip)) {
    return { enviado: true };
  }
  await registrarTentativa("reset_senha", parsed.data, ip);

  const [u] = await db
    .select()
    .from(tables.usuario)
    .where(eq(tables.usuario.email, parsed.data));

  // Email não cadastrado ou conta desativada: mesma resposta de sucesso,
  // para não revelar quais emails têm conta.
  if (u && u.ativo) {
    const token = await criarTokenRedefinicaoSenha(u, "1h");
    await enviarLinkSenha({
      para: u.email,
      nome: u.nome,
      url: urlRedefinicaoSenha(token),
      convite: false,
    });
  }
  return { enviado: true };
}
