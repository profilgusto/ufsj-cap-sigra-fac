"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { useRouter } from "next/navigation";
import { classesBotao } from "@/components/botao";

const DESCARTAR = "#descartar";

function serializar(form: HTMLFormElement): string {
  const partes: string[] = [];
  for (const [k, v] of new FormData(form).entries()) {
    partes.push(`${k}=${typeof v === "string" ? v : v.name}`);
  }
  return partes.join("\u0001");
}

/**
 * Avisa quem tenta sair de um formulário com alterações não salvas.
 *
 * - Cliques em links (inclusive "Cancelar") abrem um modal com fundo desfocado
 *   — "Continuar editando" ou "Sair sem salvar";
 * - fechar/recarregar a aba usa o diálogo nativo do navegador;
 * - as alterações são detectadas comparando os valores do formulário com os
 *   iniciais (campos nativos por input/change; campos customizados, que gravam
 *   em <input type="hidden">, por MutationObserver).
 *
 * `desativado` suspende o aviso (ex.: durante o envio).
 */
export function ConfirmarSaida({
  formRef,
  ativo = true,
  desativado = false,
  aoDescartar,
  salvar,
}: {
  formRef: RefObject<HTMLFormElement | null>;
  ativo?: boolean;
  desativado?: boolean;
  /** Ação de "sair" sem navegação (ex.: fechar o modo de edição). Elementos
   *  com `data-descartar` passam pelo aviso e, se confirmado, a executam. */
  aoDescartar?: () => void;
  /** Oferece "Salvar" no modal: envia o formulário; `voltar` é o caminho
   *  (mesma origem) para onde seguir depois de salvar, ou null. */
  salvar?: (voltar: string | null) => void;
}) {
  const router = useRouter();
  const [alterado, setAlterado] = useState(false);
  const [destino, setDestino] = useState<string | null>(null);
  const saindo = useRef(false);

  // Detecção de alterações.
  useEffect(() => {
    const form = formRef.current;
    if (!ativo || !form) return;
    let base = serializar(form);
    const inicio = Date.now();
    const verificar = () => {
      // Os campos customizados se normalizam logo após montar: nessa janela
      // curta, o que mudou ainda é o estado inicial.
      if (Date.now() - inicio < 400) {
        base = serializar(form);
        return;
      }
      setAlterado(serializar(form) !== base);
    };
    form.addEventListener("input", verificar);
    form.addEventListener("change", verificar);
    const obs = new MutationObserver(verificar);
    obs.observe(form, {
      subtree: true,
      attributes: true,
      attributeFilter: ["value"],
      childList: true,
    });
    return () => {
      form.removeEventListener("input", verificar);
      form.removeEventListener("change", verificar);
      obs.disconnect();
    };
  }, [formRef, ativo]);

  const protegido = ativo && alterado && !desativado;

  // Interceptação de links e fechamento da aba.
  useEffect(() => {
    if (!protegido) return;
    function aoClicar(e: MouseEvent) {
      if (saindo.current) return;
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const alvo = e.target as HTMLElement | null;
      if (alvo?.closest?.("[data-descartar]")) {
        e.preventDefault();
        e.stopPropagation();
        setDestino(DESCARTAR);
        return;
      }
      const a = alvo?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement)) return;
      if (a.hasAttribute("download") || a.target === "_blank") return;
      const href = a.getAttribute("href") ?? "";
      if (href.startsWith("#") || href.startsWith("mailto:")) return;
      e.preventDefault();
      e.stopPropagation();
      setDestino(a.href);
    }
    function aoSair(e: BeforeUnloadEvent) {
      if (saindo.current) return;
      e.preventDefault();
      e.returnValue = "";
    }
    document.addEventListener("click", aoClicar, true);
    window.addEventListener("beforeunload", aoSair);
    return () => {
      document.removeEventListener("click", aoClicar, true);
      window.removeEventListener("beforeunload", aoSair);
    };
  }, [protegido]);

  // Esc fecha o modal.
  useEffect(() => {
    if (!destino) return;
    function aoTeclar(e: KeyboardEvent) {
      if (e.key === "Escape") setDestino(null);
    }
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [destino]);

  if (!destino) return null;

  function sair() {
    saindo.current = true;
    if (destino === DESCARTAR) {
      setDestino(null);
      aoDescartar?.();
      saindo.current = false;
      return;
    }
    const url = new URL(destino!);
    setDestino(null);
    if (url.origin === window.location.origin) {
      router.push(url.pathname + url.search + url.hash);
    } else {
      window.location.href = url.href;
    }
  }

  function salvarESair() {
    saindo.current = true;
    let voltar: string | null = null;
    if (destino !== DESCARTAR) {
      const url = new URL(destino!);
      if (url.origin === window.location.origin)
        voltar = url.pathname + url.search + url.hash;
    }
    setDestino(null);
    salvar!(voltar);
  }

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-ufsj-gray/40 p-4 backdrop-blur-sm"
      onClick={() => setDestino(null)}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="titulo-confirmar-saida"
        className="w-full max-w-md rounded-lg border border-ufsj-gray/30 bg-card p-6 text-ink shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="titulo-confirmar-saida" className="text-lg font-bold text-accent">
          Sair sem salvar?
        </h3>
        <p className="mt-3 text-sm leading-relaxed text-ink/80">
          Você fez alterações nesta disciplina que ainda não foram salvas. Se
          sair agora, elas serão perdidas.
        </p>
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={sair}
            className={classesBotao({ tamanho: "md" })}
          >
            Sair sem salvar
          </button>
          {salvar && (
            <button
              type="button"
              onClick={salvarESair}
              className={classesBotao({ tom: "confirmar-hover", tamanho: "md" })}
            >
              Salvar
            </button>
          )}
          <button
            type="button"
            autoFocus
            onClick={() => setDestino(null)}
            className={classesBotao({ tom: "critico", tamanho: "md" })}
          >
            Continuar editando
          </button>
        </div>
      </div>
    </div>
  );
}
