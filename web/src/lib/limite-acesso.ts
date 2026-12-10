/**
 * Limite de tentativas dos fluxos de credencial expostos na internet: o login
 * (força bruta / credential stuffing) e o "esqueci a senha" (disparo em massa
 * de emails para um endereço conhecido). Baseado em contagem de linhas em
 * `tentativa_acesso` numa janela deslizante — o mesmo espírito de `tentativas`
 * em `codigo_verificacao`, generalizado para os dois fluxos.
 *
 * O limite é aplicado por EMAIL e por IP: o email contém o ataque a uma conta
 * específica, o IP contém a varredura de muitas contas a partir de uma origem.
 */
import { headers } from "next/headers";
import { and, count, eq, gt, lt } from "drizzle-orm";
import { db, tables } from "@/db";
import type { AcaoTentativa } from "@/db/schema";

/** Janela deslizante considerada na contagem. */
const JANELA_MIN = 15;

/** Teto por janela, por ação e por tipo de chave. */
const LIMITES: Record<AcaoTentativa, { email: number; ip: number }> = {
  // Login: 5 falhas seguidas para o mesmo email (o contador zera ao entrar);
  // 20 por IP cobre um laboratório ou uma sala inteira atrás do mesmo NAT.
  login: { email: 5, ip: 20 },
  // Redefinição: 3 pedidos por email na janela já é folgado para quem não
  // recebeu o primeiro; 15 por IP contém o disparo automatizado.
  reset_senha: { email: 3, ip: 15 },
  // Código de verificação do pedido de cadastro: o email recebe mensagem de
  // um terceiro, então o teto por email é baixo; o IP contém o disparo em massa.
  codigo_cadastro: { email: 5, ip: 15 },
  // Código de verificação do formulário do discente: mesmo raciocínio do
  // cadastro (o destinatário é um terceiro).
  codigo_inscricao: { email: 5, ip: 15 },
  // Códigos ERRADOS digitados (qualquer dos dois fluxos): trava a varredura
  // dos 1 milhão de combinações a partir de uma origem ou contra um e-mail.
  palpite_codigo: { email: 15, ip: 40 },
  // Feedback (logado ou pelo link do docente): 5 envios por pessoa na janela
  // bastam para relatar vários problemas; o IP contém o disparo automatizado.
  feedback: { email: 5, ip: 20 },
};

/**
 * IP do cliente conforme o proxy reverso (Traefik, em produção). Com um único
 * proxy confiável à frente, o endereço real é o ÚLTIMO item de
 * `x-forwarded-for` — o que o proxy observou e anexou. Os anteriores vêm do
 * cliente e são forjáveis, então não servem para limitar nada.
 *
 * Sem proxy (dev), o cabeçalho não existe e o limite por IP simplesmente não
 * se aplica; o limite por email continua valendo.
 */
export async function ipCliente(): Promise<string | null> {
  const xff = (await headers()).get("x-forwarded-for");
  if (!xff) return null;
  const partes = xff.split(",").map((p) => p.trim()).filter(Boolean);
  return partes.at(-1) ?? null;
}

function chaves(email: string, ip: string | null): string[] {
  return [`email:${email}`, ...(ip ? [`ip:${ip}`] : [])];
}

function inicioDaJanela(): Date {
  return new Date(Date.now() - JANELA_MIN * 60 * 1000);
}

async function contar(acao: AcaoTentativa, chave: string): Promise<number> {
  const [linha] = await db
    .select({ n: count() })
    .from(tables.tentativaAcesso)
    .where(
      and(
        eq(tables.tentativaAcesso.acao, acao),
        eq(tables.tentativaAcesso.chave, chave),
        gt(tables.tentativaAcesso.criadoEm, inicioDaJanela()),
      ),
    );
  return linha?.n ?? 0;
}

/**
 * O email (ou o IP) já estourou o teto da janela? Consultar NÃO conta como
 * tentativa — quem registra é `registrarTentativa`, depois do resultado.
 */
export async function excedeuLimite(
  acao: AcaoTentativa,
  email: string,
  ip: string | null,
): Promise<boolean> {
  const limites = LIMITES[acao];
  for (const chave of chaves(email, ip)) {
    const teto = chave.startsWith("email:") ? limites.email : limites.ip;
    if ((await contar(acao, chave)) >= teto) return true;
  }
  return false;
}

/** Contabiliza uma tentativa (login malsucedido, pedido de redefinição). */
export async function registrarTentativa(
  acao: AcaoTentativa,
  email: string,
  ip: string | null,
): Promise<void> {
  await db
    .insert(tables.tentativaAcesso)
    .values(chaves(email, ip).map((chave) => ({ acao, chave })));
}

/**
 * Zera o contador de um email após um login bem-sucedido, para que tentativas
 * esquecidas não punam quem acabou de provar a identidade. O contador do IP
 * permanece: um acerto no meio de uma varredura não deve liberá-la.
 */
export async function limparTentativas(
  acao: AcaoTentativa,
  email: string,
): Promise<void> {
  await db
    .delete(tables.tentativaAcesso)
    .where(
      and(
        eq(tables.tentativaAcesso.acao, acao),
        eq(tables.tentativaAcesso.chave, `email:${email}`),
      ),
    );
}

/** Descarta tentativas fora da janela (chamado pelo agendador). */
export async function purgarTentativasAntigas(): Promise<void> {
  await db
    .delete(tables.tentativaAcesso)
    .where(lt(tables.tentativaAcesso.criadoEm, inicioDaJanela()));
}

/** Mensagem única dos dois fluxos, sem revelar qual limite foi atingido. */
export const ERRO_LIMITE =
  `muitas tentativas — aguarde ${JANELA_MIN} minutos e tente de novo`;
