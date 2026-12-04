import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { MenuNavegacao } from "@/components/menu-navegacao";
import { FeedbackBotao } from "@/components/feedback-botao";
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
}: {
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
}) {
  const usuario = await getUsuarioSessao();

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
    <div className="bg-ufsj-red text-ufsj-white border-b border-white/20">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-2 sm:gap-y-3 sm:px-6 sm:py-3 sm:min-h-[5.5rem]">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <Link href={logoHref} className="shrink-0 hover:opacity-90" title="FAC — Início">
            <Image
              src={comBasePath("/logo-cap.svg")}
              alt="UFSJ — Campus Alto Paraopeba"
              width={132}
              height={72}
              className="h-10 w-auto sm:h-14"
              priority
            />
          </Link>
          <div className="min-w-0 leading-tight">
            {sobretitulo && (
              <div className="topbar-sub text-sm opacity-90">{sobretitulo}</div>
            )}
            <h1 className="truncate text-xl font-bold">{titulo}</h1>
            {subtitulo && (
              <div className="topbar-sub text-sm opacity-90">{subtitulo}</div>
            )}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 sm:gap-4">
          {acoes}
          <div className="flex items-center gap-1 sm:gap-3">
            {usuario && !semMenuUsuario && (
              <MenuNavegacao grupos={gruposNavegacao(usuario)} />
            )}
            {usuario && !semMenuUsuario && <FeedbackBotao />}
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
          </div>
        </div>
      </div>
    </div>
  );
}
