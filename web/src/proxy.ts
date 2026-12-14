import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_SESSAO, verificarTokenSessao } from "@/lib/sessao";

/**
 * Prefixos acessíveis sem login:
 * - /: portal público (disciplinas do curso, somente leitura, com botão "Entrar no FAC");
 * - /privacidade: aviso de privacidade (LGPD);
 * - /login, /esqueci-senha, /redefinir-senha: fluxo de autenticação;
 * - /inscricao-periodica-formulario: fluxo público do discente (verificação por código de email);
 * - /editar-plano-ensino: link mágico do professor (token próprio na URL);
 * - /api/dev: rotas de desenvolvimento (elas mesmas se bloqueiam em produção).
 */
const PREFIXOS_PUBLICOS = [
  "/",
  "/login",
  "/privacidade",
  "/esqueci-senha",
  "/redefinir-senha",
  "/inscricao-periodica-formulario",
  "/editar-plano-ensino",
  "/api/dev",
];

/**
 * Checagem OTIMISTA de autenticação: valida apenas o cookie de sessão
 * (assinatura/expiração), sem tocar o banco — o proxy roda em toda navegação,
 * inclusive prefetch. A checagem segura (usuário ativo, papel) acontece nas
 * pages/actions via `lib/auth.ts`.
 */
export default async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Rotas de desenvolvimento não existem em produção: 404 já no proxy, sem
  // depender de cada rota se bloquear (defesa em profundidade).
  if (
    process.env.NODE_ENV === "production" &&
    (pathname === "/api/dev" || pathname.startsWith("/api/dev/"))
  ) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  if (PREFIXOS_PUBLICOS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return NextResponse.next();
  }

  const token = req.cookies.get(COOKIE_SESSAO)?.value;
  const usuarioId = await verificarTokenSessao(token);
  if (usuarioId) return NextResponse.next();

  // APIs respondem 401; páginas vão para o login guardando o destino.
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "não autenticado" }, { status: 401 });
  }
  // clone() preserva o basePath (ex.: /fac) — `new URL("/login", …)` o perderia.
  const destino = pathname + req.nextUrl.search;
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  // O destino leva a query junto (ex.: ?semestre=…), para o login devolver à mesma vista.
  url.searchParams.set("voltar", destino);
  return NextResponse.redirect(url);
}

export const config = {
  // Exclui estáticos do Next e os arquivos do public/ (logos, favicon etc.).
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)",
  ],
};
