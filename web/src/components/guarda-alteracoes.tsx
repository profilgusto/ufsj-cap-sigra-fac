"use client";

import { useEffect, useSyncExternalStore } from "react";
import { classesBotao } from "@/components/botao";

/**
 * Guarda de alterações não salvas. Quem tem um rascunho pendente (ex.: as
 * atribuições de análise da tela de Planos de Ensino) avisa o store com
 * `useAlteracoesPendentes`; enquanto houver pendência:
 *
 * - links e fechar/recarregar a aba são interceptados (o link abre o aviso; a
 *   aba usa o diálogo nativo do navegador);
 * - ações que também sairiam da tela — desligar o modo edição, trocar de modo,
 *   trocar de curso/semestre — consultam `bloquearSePendente()` e, se ela
 *   devolver `true`, não prosseguem: o aviso já foi aberto.
 *
 * O aviso é um diálogo central com fundo desfocado e um único botão: a saída é
 * salvar (ou descartar) pelos botões da própria tela.
 */
const listeners = new Set<() => void>();
let pendente = false;
let mensagem = "";
let avisoAberto = false;
// Depois que o aviso é fechado, os botões de salvar/descartar chamam atenção.
let destaque = false;

function notificar() {
  for (const l of listeners) l();
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/** `true` (e abre o aviso) se há alterações não salvas: quem chama deve parar. */
export function bloquearSePendente(): boolean {
  if (!pendente) return false;
  avisoAberto = true;
  notificar();
  return true;
}

/**
 * Pede que os botões de salvar/descartar da tela chamem atenção (contorno e
 * texto coloridos). Para telas com avisos próprios de "saída sem salvar":
 * liga quando o aviso aparece e desliga com `limparAtencao()`.
 */
export function chamarAtencao() {
  if (destaque) return;
  destaque = true;
  notificar();
}

export function limparAtencao() {
  if (!destaque) return;
  destaque = false;
  notificar();
}

/**
 * Mantém o destaque ligado enquanto `ativo` (ex.: o aviso inline de descarte
 * está visível) e o desliga ao terminar ou ao desmontar.
 */
export function useChamarAtencao(ativo: boolean) {
  useEffect(() => {
    if (!ativo) return;
    chamarAtencao();
    return () => limparAtencao();
  }, [ativo]);
}

/** Há alterações pendentes agora? (leitura pontual, fora do render) */
export function haAlteracoesPendentes(): boolean {
  return pendente;
}

/**
 * Registra, enquanto `ativo`, que a tela tem alterações não salvas. Instala a
 * interceptação de links e o aviso de fechar a aba.
 */
export function useAlteracoesPendentes(ativo: boolean, texto: string) {
  useEffect(() => {
    pendente = ativo;
    mensagem = texto;
    if (!ativo) {
      avisoAberto = false;
      destaque = false;
    }
    notificar();
    if (!ativo) return;

    // Links: cancela a navegação antes que o roteador a veja (captura no
    // document) e abre o aviso. Downloads/rotas de API não saem da página.
    function aoClicar(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0) return;
      const a = (e.target as HTMLElement | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement)) return;
      if (a.hasAttribute("download") || a.target === "_blank") return;
      const href = a.getAttribute("href") ?? "";
      if (href.startsWith("#") || href.startsWith("mailto:")) return;
      if (a.pathname.startsWith("/api/") || a.pathname.includes("/api/")) return;
      e.preventDefault();
      e.stopPropagation();
      avisoAberto = true;
      notificar();
    }
    // Fechar/recarregar a aba: diálogo nativo (o texto não é personalizável).
    function aoSair(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = "";
    }
    document.addEventListener("click", aoClicar, true);
    window.addEventListener("beforeunload", aoSair);
    return () => {
      document.removeEventListener("click", aoClicar, true);
      window.removeEventListener("beforeunload", aoSair);
      pendente = false;
      avisoAberto = false;
      destaque = false;
      notificar();
    };
  }, [ativo, texto]);
}

/**
 * `true` depois que o aviso de alterações pendentes foi fechado e enquanto a
 * pendência durar: quem salva/descarta usa para realçar seus botões.
 */
export function useDestaqueAlteracoes(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => destaque,
    () => false,
  );
}

/** Diálogo do aviso; monte-o uma vez, junto de quem registra a pendência. */
export function AvisoAlteracoesPendentes() {
  const aberto = useSyncExternalStore(
    subscribe,
    () => avisoAberto,
    () => false,
  );
  const texto = useSyncExternalStore(
    subscribe,
    () => mensagem,
    () => "",
  );

  function fechar() {
    avisoAberto = false;
    destaque = true;
    notificar();
  }

  useEffect(() => {
    if (!aberto) return;
    function aoTeclar(e: KeyboardEvent) {
      if (e.key === "Escape") fechar();
    }
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [aberto]);

  if (!aberto) return null;
  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-ufsj-gray/40 p-4 backdrop-blur-sm"
      onClick={fechar}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="titulo-alteracoes-pendentes"
        className="w-full max-w-md rounded-lg border border-ufsj-gray/30 bg-card p-6 text-ink shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3
          id="titulo-alteracoes-pendentes"
          className="text-lg font-bold text-accent"
        >
          Há alterações não salvas
        </h3>
        <p className="mt-3 text-sm leading-relaxed text-ink/80">{texto}</p>
        <div className="mt-6 flex justify-end">
          <button
            type="button"
            autoFocus
            onClick={fechar}
            className={classesBotao({ tom: "critico", tamanho: "md" })}
          >
            Voltar e salvar
          </button>
        </div>
      </div>
    </div>
  );
}
