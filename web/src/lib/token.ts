import { SignJWT, jwtVerify } from "jose";
import { and, eq, isNull } from "drizzle-orm";
import { db, tables } from "@/db";
import { referenciaSenha } from "@/lib/senha";
import { segredoJwt } from "@/lib/segredo-jwt";

/** Validade do link de edição do professor. */
const VALIDADE_DIAS = 60;

/** Docente autenticado por um link mágico de edição. */
export type IdentidadeEdicao = { ofertaId: string; professorId: string };

/**
 * Gera um link mágico para um docente específico da oferta e o persiste
 * (permite revogação/reexibição e identificação de quem abre o link).
 */
export async function criarTokenEdicao(ofertaId: string, professorId: string) {
  const jti = crypto.randomUUID();
  const expiraEm = new Date(Date.now() + VALIDADE_DIAS * 24 * 60 * 60 * 1000);

  // O banco guarda só o `jti` e a expiração — NUNCA o JWT. Um vazamento do
  // banco (ou de um backup) não entrega links de edição válidos.
  await db.insert(tables.tokenEdicao).values({
    ofertaId,
    professorId,
    jwtJti: jti,
    expiraEm,
  });

  return assinarTokenEdicao({ ofertaId, professorId, jwtJti: jti, expiraEm });
}

/**
 * Assina o JWT de um token de edição. Também serve para REEXIBIR um link já
 * emitido: a validação (`verificarTokenEdicao`) confere a assinatura e a linha
 * do `jti` no banco, então reassinar com o mesmo `jti` e a mesma expiração
 * produz um link equivalente — e a revogação continua valendo.
 */
export async function assinarTokenEdicao(t: {
  ofertaId: string;
  professorId: string;
  jwtJti: string;
  expiraEm: Date;
}): Promise<string> {
  return new SignJWT({ ofertaId: t.ofertaId, professorId: t.professorId })
    .setProtectedHeader({ alg: "HS256" })
    .setJti(t.jwtJti)
    .setIssuedAt()
    .setExpirationTime(t.expiraEm)
    .sign(segredoJwt());
}

/**
 * Valida um token de edição: assinatura, expiração e não-revogação no banco.
 * Retorna a oferta e o docente do link, ou null se inválido.
 */
export async function verificarTokenEdicao(
  token: string,
): Promise<IdentidadeEdicao | null> {
  let payload;
  try {
    ({ payload } = await jwtVerify(token, segredoJwt()));
  } catch {
    return null;
  }
  if (
    typeof payload.ofertaId !== "string" ||
    typeof payload.professorId !== "string" ||
    !payload.jti
  )
    return null;

  const [row] = await db
    .select()
    .from(tables.tokenEdicao)
    .where(
      and(
        eq(tables.tokenEdicao.jwtJti, payload.jti),
        isNull(tables.tokenEdicao.revogadoEm),
      ),
    );
  if (
    !row ||
    row.ofertaId !== payload.ofertaId ||
    row.professorId !== payload.professorId
  )
    return null;

  // Marca primeiro uso (auditoria) e avança o status da oferta ao primeiro
  // acesso do docente ao link (link_enviado → link_aberto). O carimbo do 1º
  // acesso da OFERTA só é gravado uma vez; a guarda de status evita regredir
  // uma oferta que já esteja em etapa mais adiantada (reabrir não retrocede).
  if (!row.usadoEm) {
    const agora = new Date();
    await db
      .update(tables.tokenEdicao)
      .set({ usadoEm: agora })
      .where(eq(tables.tokenEdicao.id, row.id));

    await db
      .update(tables.oferta)
      .set({ status: "link_aberto", linkAbertoEm: agora })
      .where(
        and(
          eq(tables.oferta.id, payload.ofertaId),
          eq(tables.oferta.status, "link_enviado"),
        ),
      );
    // Se a oferta já passou de link_enviado mas ainda não tem carimbo de 1º
    // acesso (ex.: link aberto pela 1ª vez já em preenchimento por outro
    // docente), preserva a informação sem mexer no status.
    await db
      .update(tables.oferta)
      .set({ linkAbertoEm: agora })
      .where(
        and(
          eq(tables.oferta.id, payload.ofertaId),
          isNull(tables.oferta.linkAbertoEm),
        ),
      );
  }
  return { ofertaId: payload.ofertaId, professorId: payload.professorId };
}

/** Validade do token de inscrição verificada (fluxo do discente). */
const VALIDADE_INSCRICAO_HORAS = 2;

/**
 * Token de curta duração emitido após o discente confirmar o código de
 * verificação por email. Carrega também o CURSO do discente (detectado pelo
 * espelho de alunos ou escolhido manualmente). Stateless (sem linha no
 * banco): a vida curta dispensa revogação. O claim `escopo` impede o uso
 * cruzado com o token de edição.
 */
export async function criarTokenInscricao(email: string, cursoId: string) {
  return new SignJWT({ email, cursoId, escopo: "inscricao" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${VALIDADE_INSCRICAO_HORAS}h`)
    .sign(segredoJwt());
}

/** Valida o token de inscrição; retorna o email verificado + curso ou null. */
export async function verificarTokenInscricao(
  token: string,
): Promise<{ email: string; cursoId: string } | null> {
  let payload;
  try {
    ({ payload } = await jwtVerify(token, segredoJwt()));
  } catch {
    return null;
  }
  if (
    payload.escopo !== "inscricao" ||
    typeof payload.email !== "string" ||
    typeof payload.cursoId !== "string"
  )
    return null;
  return { email: payload.email, cursoId: payload.cursoId };
}

/**
 * URL pública da área de revisão do colegiado, já no semestre indicado
 * (`semestre` = "ano-número"). Sem sessão, o proxy leva ao login e devolve para
 * esta mesma URL.
 */
export function urlRevisaoPlanos(semestre: string) {
  const base = process.env.APP_URL ?? "http://localhost:3000";
  return `${base}/revisar-planos-ensino?semestre=${encodeURIComponent(semestre)}`;
}

/** URL pública do link de edição. */
export function urlEdicao(token: string) {
  const base = process.env.APP_URL ?? "http://localhost:3000";
  return `${base}/editar-plano-ensino/${token}`;
}

/**
 * Token de redefinição de senha (também usado como convite para definir a
 * primeira senha). Stateless e de uso único sem tabela: carrega uma
 * referência do hash atual da senha (`ref`) — quando a senha muda, a
 * referência muda e o token deixa de valer.
 */
export async function criarTokenRedefinicaoSenha(
  usuario: { id: string; senhaHash: string },
  validade: "1h" | "24h" = "1h",
) {
  return new SignJWT({ escopo: "reset-senha", ref: referenciaSenha(usuario.senhaHash) })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(usuario.id)
    .setIssuedAt()
    .setExpirationTime(validade)
    .sign(segredoJwt());
}

/**
 * Valida o token de redefinição (assinatura, expiração, escopo e referência
 * do hash vigente). Retorna o id do usuário ou null.
 */
export async function verificarTokenRedefinicaoSenha(
  token: string,
): Promise<string | null> {
  let payload;
  try {
    ({ payload } = await jwtVerify(token, segredoJwt()));
  } catch {
    return null;
  }
  if (payload.escopo !== "reset-senha" || typeof payload.sub !== "string")
    return null;

  const [u] = await db
    .select({ senhaHash: tables.usuario.senhaHash, ativo: tables.usuario.ativo })
    .from(tables.usuario)
    .where(eq(tables.usuario.id, payload.sub));
  if (!u || !u.ativo || payload.ref !== referenciaSenha(u.senhaHash)) return null;
  return payload.sub;
}

/** URL pública do link de redefinição de senha. */
export function urlRedefinicaoSenha(token: string) {
  const base = process.env.APP_URL ?? "http://localhost:3000";
  return `${base}/redefinir-senha/${token}`;
}
