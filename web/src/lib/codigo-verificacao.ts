import { and, eq, lt, sql } from "drizzle-orm";
import { db, tables } from "@/db";
import { iguaisConstante } from "@/lib/comparar";
import { excedeuLimite, ipCliente, registrarTentativa } from "@/lib/limite-acesso";

export const MAX_TENTATIVAS_CODIGO = 5;

export type ConferenciaCodigo =
  | { ok: true }
  | { ok: false; motivo: "limite" | "tentativas" | "incorreto" };

/**
 * Confere o código de uma linha de `codigo_verificacao` SEM consumi-la.
 *
 * A tentativa é reservada com um UPDATE condicional (`tentativas < máx`)
 * ANTES da comparação: requisições paralelas não conseguem passar do teto de
 * palpites, o que um SELECT seguido de UPDATE permitiria. Acertando, a
 * reserva é devolvida (o código ainda é usado de novo na etapa seguinte).
 * Os palpites errados também contam no limite por e-mail/IP.
 */
export async function conferirCodigoAtomico(
  linha: { id: string; codigo: string },
  email: string,
  informado: string,
): Promise<ConferenciaCodigo> {
  const ip = await ipCliente();
  if (await excedeuLimite("palpite_codigo", email, ip))
    return { ok: false, motivo: "limite" };

  const [reservada] = await db
    .update(tables.codigoVerificacao)
    .set({ tentativas: sql`${tables.codigoVerificacao.tentativas} + 1` })
    .where(
      and(
        eq(tables.codigoVerificacao.id, linha.id),
        lt(tables.codigoVerificacao.tentativas, MAX_TENTATIVAS_CODIGO),
      ),
    )
    .returning({ id: tables.codigoVerificacao.id });
  if (!reservada) return { ok: false, motivo: "tentativas" };

  if (!iguaisConstante(linha.codigo, informado)) {
    await registrarTentativa("palpite_codigo", email, ip);
    return { ok: false, motivo: "incorreto" };
  }

  await db
    .update(tables.codigoVerificacao)
    .set({ tentativas: sql`${tables.codigoVerificacao.tentativas} - 1` })
    .where(eq(tables.codigoVerificacao.id, linha.id));
  return { ok: true };
}
