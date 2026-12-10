import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { MenuNavegacao } from "@/components/menu-navegacao";
import { FeedbackBotao } from "@/components/feedback-botao";
import { TopbarFixa } from "@/components/topbar-fixa";
import { ThemeToggle } from "@/components/theme-toggle";
import { UserMenu } from "@/components/user-menu";
import { count, eq } from "drizzle-orm";
import { db, tables } from "@/db";
import { getUsuarioSessao, ROTULO_PAPEL, temPapel } from "@/lib/auth";
import { comBasePath } from "@/lib/base-path";
import { gruposNavegacao } from "@/lib/navegacao";

const SUBTITULO_PADRAO = (
  <>
    <span className="block max-sm:hidden">Ferramentas de Apoio à Coordenação</span>
    <span className="block opacity-90 max-sm:hidden">UFSJ · Campus Alto Paraopeba</span>
  </>
);

/**
 * Cabeçalho padrão de todas as páginas: logo do CAP à esquerda, título e
 * subtítulo específicos de cada página no centro, e à direita o tema
 * claro/escuro e o usuário logado — além de eventuais ações próprias da
 * página (switch de modo edição, botões de cadastro etc.) passadas em `acoes`.
 */
export async function Topbar({
  titulo = "SIGRA - FAC",
  subtitulo = SUBTITULO_PADRAO,
  sobretitulo,
  acoes,
  logoHref = "/inicio",
  semMenuUsuario = false,
  acaoUsuario,
  feedbackTokenEdicao,
}: {
  /** Link de edição do docente: habilita o feedback sem sessão, autenticado pelo token. */
  feedbackTokenEdicao?: string;
  titulo?: ReactNode;
  subtitulo?: ReactNode;
  /** Linha acima do título: link "← Voltar" ou uma legenda (ex.: "UFSJ — Eng. Mecatrônica"). */
  sobretitulo?: ReactNode;
  /** Botões/switches específicos da página, exibidos à esquerda do tema/usuário. */
  acoes?: ReactNode;
  /** Destino do logo; o portal público aponta para "/" (o início exige login). */
  logoHref?: string;
  /** Oculta o menu do usuário (o portal público já traz o seu em `acoes`). */
  semMenuUsuario?: boolean;
  /** Botão de conta (ex.: login do portal público), sempre no canto direito. */
  acaoUsuario?: ReactNode;
}) {
  const usuario = await getUsuarioSessao();

  // Títulos "FAC - Página - Curso…": no celular sobra só "Página".
  let tituloCurto: { curto: string; resto: string } | null = null;
  if (typeof titulo === "string" && titulo.startsWith("FAC - ")) {
    const corpo = titulo.slice("FAC - ".length);
    const curto = corpo.split(" - ")[0];
    tituloCurto = { curto, resto: corpo.slice(curto.length) };
  }

  // Chip do menu: pedidos de cadastro pendentes, só para quem os analisa.
  let solicitacoesCadastro = 0;
  if (usuario && !semMenuUsuario && temPapel(usuario.papel, "admin")) {
    const [linha] = await db
      .select({ n: count() })
      .from(tables.solicitacaoCadastro)
      .where(eq(tables.solicitacaoCadastro.status, "pendente"));
    solicitacoesCadastro = linha?.n ?? 0;
  }

  // Chip do menu: feedbacks ainda não tratados (só admin).
  let feedbacksNovos = 0;
  if (usuario && !semMenuUsuario && temPapel(usuario.papel, "admin")) {
    const [linha] = await db
      .select({ n: count() })
      .from(tables.feedback)
      .where(eq(tables.feedback.status, "recebido"));
    feedbacksNovos = linha?.n ?? 0;
  }

  return (
    <TopbarFixa>
    <div className="bg-ufsj-red text-ufsj-white border-b border-white/20">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-0 px-3 py-1.5 sm:gap-x-6 sm:gap-y-1 sm:px-6 sm:py-1.5">
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:flex-none sm:gap-4">
          <Link href={logoHref} className="shrink-0 hover:opacity-90" data-dica="FAC — Início">
            <Image
              src={comBasePath("/logo-cap.svg")}
              alt="UFSJ — Campus Alto Paraopeba"
              width={132}
              height={72}
              className="h-8 w-auto sm:h-10"
              priority
            />
          </Link>
          <div className="min-w-0 leading-tight">
            {sobretitulo && (
              <div className="topbar-sub text-xs opacity-90 sm:text-[0.8rem]">{sobretitulo}</div>
            )}
            <h1 className="text-sm font-bold max-sm:line-clamp-2 sm:truncate sm:text-lg">
              {tituloCurto ? (
                <>
                  {/* No celular só a 1ª parte do título (sem o prefixo "FAC - " e
                      sem curso/semestre, que já aparecem na página). */}
                  <span className="max-sm:hidden">FAC - </span>
                  {tituloCurto.curto}
                  <span className="max-sm:hidden">{tituloCurto.resto}</span>
                </>
              ) : (
                titulo
              )}
            </h1>
            {subtitulo && (
              <div className="topbar-sub text-xs opacity-90 sm:text-[0.8rem]">{subtitulo}</div>
            )}
          </div>
        </div>
        <div className="ml-auto flex shrink-0 items-center justify-end gap-0.5 sm:gap-4">
          {acoes}
          <div className="flex items-center gap-0.5 sm:gap-3">
            {usuario && !semMenuUsuario && (
              <MenuNavegacao grupos={gruposNavegacao(usuario)} />
            )}
            {usuario && !semMenuUsuario && <FeedbackBotao />}
            {feedbackTokenEdicao && (
              <FeedbackBotao tokenEdicao={feedbackTokenEdicao} />
            )}
            <ThemeToggle />
            {usuario && !semMenuUsuario && (
              <UserMenu
                nome={usuario.nome}
                papel={ROTULO_PAPEL[usuario.papel]}
                admin={temPapel(usuario.papel, "admin")}
                sigra={temPapel(usuario.papel, "sigra")}
                solicitacoesCadastro={solicitacoesCadastro}
                feedbacksNovos={feedbacksNovos}
              />
            )}
            {acaoUsuario}
          </div>
        </div>
      </div>
    </div>
    </TopbarFixa>
  );
}
