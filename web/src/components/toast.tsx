"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Duração do esmaecimento de entrada/saída (ms). */
const FADE_MS = 200;

/** Duração padrão de cada variante (ms) — erros ficam mais tempo em tela. */
const DURACAO_PADRAO: Record<VarianteToast, number> = {
  neutro: 3000,
  sucesso: 3000,
  erro: 6000,
};

/**
 * Tom do aviso: `neutro` para confirmações silenciosas, `sucesso` para o
 * resultado de uma ação pedida pelo usuário, `erro` para falhas.
 */
export type VarianteToast = "neutro" | "sucesso" | "erro";

/** Cor da barra regressiva por variante. */
const COR_BARRA: Record<VarianteToast, string> = {
  neutro: "bg-ufsj-red/60",
  sucesso: "bg-green-600/70 dark:bg-green-400/70",
  erro: "bg-ufsj-red",
};

/** Cor do ícone por variante (`neutro` não tem ícone). */
const COR_ICONE: Record<VarianteToast, string> = {
  neutro: "",
  sucesso: "text-green-700 dark:text-green-400",
  erro: "text-accent",
};

/** Ícone de confirmação (visto) da variante `sucesso`. */
function IconeVisto() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

/** Ícone de alerta da variante `erro`. */
function IconeAlerta() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5v5" />
      <path d="M12 16.2h.01" />
    </svg>
  );
}

/**
 * Aviso rápido e discreto no topo da viewport, dispensado sozinho após alguns
 * segundos (ou pelo botão de fechar). Entra e sai esmaecendo; uma barra na
 * base regride junto com o tempo restante.
 *
 * É o estilo padrão de notificação da aplicação: toda confirmação de ação
 * (salvar, enviar, remover) e toda falha recuperável devem aparecer aqui, e
 * não em faixas fixas dentro da página. Prefira o hook `useToast`, que já
 * cuida do estado e da renderização.
 */
export function Toast({
  mensagem,
  onDispensar,
  variante = "neutro",
  duracaoMs = DURACAO_PADRAO[variante],
}: {
  mensagem: string;
  onDispensar: () => void;
  variante?: VarianteToast;
  duracaoMs?: number;
}) {
  // `visivel` dispara o esmaecimento de entrada após montar; `saindo` inicia o
  // de saída, e só então (passado o fade) o aviso é de fato removido.
  const [visivel, setVisivel] = useState(false);
  const [saindo, setSaindo] = useState(false);

  const iniciarSaida = useCallback(() => setSaindo(true), []);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setVisivel(true));
    const t = setTimeout(iniciarSaida, duracaoMs);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
    };
  }, [duracaoMs, iniciarSaida]);

  useEffect(() => {
    if (!saindo) return;
    const t = setTimeout(onDispensar, FADE_MS);
    return () => clearTimeout(t);
  }, [saindo, onDispensar]);

  return (
    <div className="pointer-events-none fixed inset-x-0 top-4 z-[60] flex justify-center px-4">
      <div
        role="status"
        aria-live="polite"
        className={`pointer-events-auto relative w-full max-w-md overflow-hidden rounded-lg border border-ufsj-gray/30 bg-card pr-9 shadow-lg transition-all duration-200 ease-out ${
          visivel && !saindo
            ? "translate-y-0 opacity-100"
            : "-translate-y-2 opacity-0"
        }`}
      >
        <div className="flex items-start gap-2 px-4 py-2.5">
          {variante !== "neutro" && (
            <span className={`mt-0.5 shrink-0 ${COR_ICONE[variante]}`}>
              {variante === "sucesso" ? <IconeVisto /> : <IconeAlerta />}
            </span>
          )}
          <p className="text-sm text-ink">{mensagem}</p>
        </div>
        <button
          type="button"
          onClick={iniciarSaida}
          aria-label="Fechar aviso"
          className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded text-lg leading-none text-ufsj-gray/70 hover:bg-ufsj-gray/10 hover:text-ink"
        >
          ×
        </button>
        {/* Barra regressiva na base: encolhe de 100% a 0 ao longo da duração. */}
        <div
          className={`animate-barra-toque absolute bottom-0 left-0 h-0.5 ${COR_BARRA[variante]}`}
          style={{ animationDuration: `${duracaoMs}ms` }}
        />
      </div>
    </div>
  );
}

/**
 * Estado pronto para notificar: `notificar(mensagem, variante)` mostra o aviso
 * e `toast` é o elemento a incluir na árvore (`null` quando não há aviso).
 *
 * ```tsx
 * const { notificar, toast } = useToast();
 * // …
 * notificar("Rascunho salvo.", "sucesso");
 * return <>{conteudo}{toast}</>;
 * ```
 *
 * Cada chamada substitui o aviso anterior; a `chave` remonta o componente para
 * que a animação e a contagem regressiva recomecem mesmo com a mesma mensagem.
 */
export function useToast() {
  const [aviso, setAviso] = useState<{
    chave: number;
    mensagem: string;
    variante: VarianteToast;
  } | null>(null);
  const proximaChave = useRef(0);

  const notificar = useCallback(
    (mensagem: string, variante: VarianteToast = "neutro") =>
      setAviso({ chave: proximaChave.current++, mensagem, variante }),
    [],
  );

  const dispensar = useCallback(() => setAviso(null), []);

  return {
    notificar,
    dispensar,
    toast: aviso ? (
      <Toast
        key={aviso.chave}
        mensagem={aviso.mensagem}
        variante={aviso.variante}
        onDispensar={dispensar}
      />
    ) : null,
  };
}
