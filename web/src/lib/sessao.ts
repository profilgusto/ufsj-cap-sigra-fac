import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { referenciaSenha } from "@/lib/senha";
import { segredoJwt } from "@/lib/segredo-jwt";

export const COOKIE_SESSAO = "fac_sessao";

/** Validade da sessão de usuário logado. */
const VALIDADE_DIAS = 7;

/**
 * Cria a sessão do usuário: JWT assinado (claim `escopo` evita uso cruzado
 * com os tokens de edição/inscrição) guardado em cookie httpOnly. O papel NÃO
 * vai no token — é lido do banco a cada verificação (ver `lib/auth.ts`), para
 * que trocas de papel e desativações tenham efeito imediato.
 */
export async function criarSessao(usuarioId: string, senhaHash: string) {
  const expiraEm = new Date(Date.now() + VALIDADE_DIAS * 24 * 60 * 60 * 1000);
  const token = await new SignJWT({ escopo: "sessao", ref: referenciaSenha(senhaHash) })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(usuarioId)
    .setIssuedAt()
    .setExpirationTime(expiraEm)
    .sign(segredoJwt());

  (await cookies()).set(COOKIE_SESSAO, token, {
    httpOnly: true,
    // Secure segue o protocolo real de publicação (APP_URL), não o NODE_ENV:
    // um build de produção servido em http (teste local) perderia o cookie.
    secure: (process.env.APP_URL ?? "").startsWith("https://"),
    sameSite: "lax",
    expires: expiraEm,
    path: "/",
  });
}

/**
 * Valida um token de sessão (assinatura + expiração + escopo) e retorna o id
 * do usuário, ou null. Não consulta o banco — é a checagem otimista usada
 * também pelo proxy; a checagem completa fica em `lib/auth.ts`.
 */
export async function verificarTokenSessao(
  token: string | undefined,
): Promise<string | null> {
  return (await lerTokenSessao(token))?.usuarioId ?? null;
}

/**
 * Como `verificarTokenSessao`, mas devolve também `ref` — a referência do hash
 * de senha vigente na emissão. `lib/auth.ts` a compara com a atual: trocar a
 * senha invalida as sessões já abertas (inclusive a de quem a roubou).
 */
export async function lerTokenSessao(
  token: string | undefined,
): Promise<{ usuarioId: string; ref: string } | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, segredoJwt());
    if (
      payload.escopo !== "sessao" ||
      typeof payload.sub !== "string" ||
      typeof payload.ref !== "string"
    )
      return null;
    return { usuarioId: payload.sub, ref: payload.ref };
  } catch {
    return null;
  }
}

export async function encerrarSessao() {
  (await cookies()).delete(COOKIE_SESSAO);
}
