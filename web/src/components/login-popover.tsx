"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { sairDoPortal } from "@/app/login/actions";
import { LoginForm } from "@/app/login/login-form";
import { SolicitarCadastroForm } from "@/app/login/solicitar-cadastro-form";
import { classesBotao } from "@/components/botao";

/**
 * Botão-ícone de "pessoinha" do portal público (mesmo estilo do ThemeToggle e
 * do UserMenu) que abre, ancorado a ele, um popover com o formulário de login.
 * O formulário é o mesmo de `/login`: ao autenticar, a action `entrar`
 * redireciona para o FAC (`/inicio`).
 *
 * Com sessão ativa (`nome`), o ícone continua sendo a "pessoinha" e o popover
 * mostra a saudação, "Acessar o FAC" e um discreto "Deslogar".
 */
export function LoginPopover({ nome }: { nome?: string }) {
  const [aberto, setAberto] = useState(false);
  /** Troca o conteúdo do popover pelo formulário de solicitação de cadastro. */
  const [cadastro, setCadastro] = useState(false);
  /** Fluxo de cadastro já iniciado: mantém o formulário montado, com o estado. */
  const [cadastroIniciado, setCadastroIniciado] = useState(false);
  const raizRef = useRef<HTMLDivElement>(null);

  // Fechar NÃO reinicia o cadastro: ao reabrir, o modal volta à mesma etapa.
  // O estado só zera ao recarregar a página ou ao concluir o pedido.
  const fechar = useCallback(() => setAberto(false), []);

  useEffect(() => {
    if (!aberto) return;
    // Foca o email ao abrir (o popover só monta quando aberto).
    raizRef.current?.querySelector<HTMLInputElement>("#email")?.focus();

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

  return (
    <div ref={raizRef} className="relative">
      <button
        type="button"
        onClick={() => (aberto ? fechar() : setAberto(true))}
        aria-haspopup="dialog"
        aria-expanded={aberto}
        aria-label={nome ? `Menu de ${nome}` : "Entrar no FAC"}
        data-dica={nome ?? "Entrar no FAC"}
        data-dica-fim
        className={`grid h-9 w-9 sm:h-8 sm:w-8 place-items-center rounded-md text-sm font-semibold transition ${
          aberto
            ? "bg-ufsj-white text-ufsj-red"
            : "text-ufsj-white/90 hover:bg-ufsj-white/15"
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" />
        </svg>
      </button>

      {(aberto || cadastroIniciado) && (
        <div
          role="dialog"
          aria-label={nome ? "Menu do usuário" : "Logar no FAC"}
          hidden={!aberto}
          className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] text-left text-sm text-ink shadow-lg"
        >
          {nome ? (
            <div className="space-y-4 rounded-lg border border-ufsj-gray/30 bg-card p-5">
              <p className="text-base">
                Olá, <strong>{nome}</strong>
              </p>
              <Link
                href="/inicio"
                className={classesBotao({ tamanho: "lg", className: "w-full" })}
              >
                Acessar o FAC
              </Link>
              <form action={sairDoPortal} className="text-center">
                <button
                  type="submit"
                  className="text-xs text-ufsj-gray underline hover:text-accent"
                >
                  Deslogar
                </button>
              </form>
            </div>
          ) : (
            <>
              {!cadastro && (
                <LoginForm
                  titulo="Logar no FAC"
                  onSolicitarCadastro={() => {
                    setCadastroIniciado(true);
                    setCadastro(true);
                  }}
                />
              )}
              {/* Permanece montado (só oculto) depois de iniciado, para que
                  fechar o popover ou voltar ao login não perca a etapa. */}
              {cadastroIniciado && (
                <div hidden={!cadastro}>
                  <SolicitarCadastroForm
                    onVoltar={() => setCadastro(false)}
                    onConcluir={() => {
                      // Pedido enviado: o próximo "Solicitar cadastro" começa do zero.
                      setCadastroIniciado(false);
                      setCadastro(false);
                      fechar();
                    }}
                  />
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
