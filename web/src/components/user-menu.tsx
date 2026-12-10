"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { sair } from "@/app/login/actions";

/**
 * Botão do usuário logado na topbar (mesmo estilo do ThemeToggle): mostra só a
 * inicial do primeiro nome e abre um menu suspenso com nome completo, papel,
 * opções de admin (se aplicável) e "Sair".
 */
export function UserMenu({
  nome,
  papel,
  admin = false,
  sigra = false,
  solicitacoesCadastro = 0,
  feedbacksNovos = 0,
}: {
  nome: string;
  papel: string;
  admin?: boolean;
  /** SIGRA ou admin: acesso a Gerenciar graduação. */
  sigra?: boolean;
  /** Pedidos de cadastro pendentes (só admin): vira um chip no item de usuários. */
  solicitacoesCadastro?: number;
  /** Feedbacks ainda no estado "recebido" (só admin). */
  feedbacksNovos?: number;
}) {
  const [aberto, setAberto] = useState(false);
  const raizRef = useRef<HTMLDivElement>(null);

  const fechar = useCallback(() => setAberto(false), []);

  useEffect(() => {
    if (!aberto) return;
    function aoClicarFora(e: MouseEvent) {
      if (!raizRef.current?.contains(e.target as Node)) fechar();
    }
    function aoTeclar(e: KeyboardEvent) {
      if (e.key === "Escape") fechar();
    }
    document.addEventListener("mousedown", aoClicarFora);
    document.addEventListener("keydown", aoTeclar);
    return () => {
      document.removeEventListener("mousedown", aoClicarFora);
      document.removeEventListener("keydown", aoTeclar);
    };
  }, [aberto, fechar]);

  const inicial = nome.trim().charAt(0).toUpperCase();

  return (
    <div ref={raizRef} className="relative">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-label={`Menu de ${nome}`}
        data-dica={nome}
        data-dica-fim
        className="grid h-9 w-9 sm:h-8 sm:w-8 place-items-center rounded-md text-sm font-semibold text-ufsj-white/90 transition hover:bg-ufsj-white/15"
      >
        {inicial}
      </button>

      {aberto && (
        <div
          role="menu"
          className="fixed inset-x-3 z-50 mt-2 overflow-hidden sm:absolute sm:inset-x-auto sm:right-0 sm:w-56 rounded-lg border border-ufsj-gray/30 bg-card text-left text-sm text-ink shadow-lg"
        >
          <div className="px-4 py-3 leading-tight">
            <p className="font-medium">{nome}</p>
            <p className="text-xs text-ufsj-gray">{papel}</p>
          </div>

          {sigra && (
            <div className="border-t border-ufsj-gray/20 py-1.5">
              <p className="px-4 pb-1 text-xs font-semibold uppercase tracking-wide text-ufsj-gray">
                Opções SIGRA
              </p>
              <Link
                href="/graduacao"
                role="menuitem"
                onClick={fechar}
                className="block w-full px-4 py-2.5 text-left text-ink hover:bg-ufsj-gray/10"
              >
                Gerenciar graduação
              </Link>
            </div>
          )}

          {admin && (
            <div className="border-t border-ufsj-gray/20 py-1.5">
              <p className="px-4 pb-1 text-xs font-semibold uppercase tracking-wide text-ufsj-gray">
                Opções admin
              </p>
              <Link
                href="/usuarios-fac"
                role="menuitem"
                onClick={fechar}
                className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-ink hover:bg-ufsj-gray/10"
              >
                Gerenciar usuários
                {solicitacoesCadastro > 0 && (
                  <span
                    className="rounded-full bg-ufsj-red px-2 py-0.5 text-xs font-semibold leading-none text-white"
                    title={`${solicitacoesCadastro} solicitação(ões) de cadastro pendente(s)`}
                  >
                    {solicitacoesCadastro}
                  </span>
                )}
              </Link>
              <Link
                href="/atividade"
                role="menuitem"
                onClick={fechar}
                className="block w-full px-4 py-2.5 text-left text-ink hover:bg-ufsj-gray/10"
              >
                Log de Atividades
              </Link>
              <Link
                href="/feedbacks"
                role="menuitem"
                onClick={fechar}
                className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-ink hover:bg-ufsj-gray/10"
              >
                Feedbacks
                {feedbacksNovos > 0 && (
                  <span
                    className="rounded-full bg-ufsj-red px-2 py-0.5 text-xs font-semibold leading-none text-white"
                    title={`${feedbacksNovos} feedback(s) ainda não tratado(s)`}
                  >
                    {feedbacksNovos}
                  </span>
                )}
              </Link>
            </div>
          )}

          <form action={sair} className="border-t border-ufsj-gray/20">
            <button
              type="submit"
              role="menuitem"
              className="block w-full px-4 py-2.5 text-left text-accent hover:bg-ufsj-red/10"
            >
              Sair
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
