"use client";

import { useCallback, useEffect, useState } from "react";
import { marcarTutorialVisto } from "./actions";
import { classesBotao } from "@/components/botao";

type Passo = {
  /** Valor do `data-tour` do elemento a destacar; `null` centraliza a caixa. */
  alvo: string | null;
  titulo: string;
  texto: string;
};

const PASSOS: Passo[] = [
  {
    alvo: null,
    titulo: "Bem-vindo(a)!",
    texto:
      "Esta é a página de edição do conteúdo do seu plano de ensino. Vamos dar uma volta rápida pelas principais áreas — leva menos de um minuto.",
  },
  {
    alvo: "topo",
    titulo: "Informações e ações",
    texto:
      "Aqui em cima ficam os cards com a disciplina em edição (e a troca entre suas disciplinas do semestre), os docentes e o status de preenchimento do plano — além dos botões de ação.",
  },
  {
    alvo: "ementa",
    titulo: "Ementa da disciplina",
    texto:
      "Esta área mostra a ementa oficial da disciplina, exatamente como consta no PPC. Use-a como referência enquanto preenche o plano.",
  },
  {
    alvo: "editor",
    titulo: "Campos de preenchimento",
    texto:
      "Cada seção do plano é escrita nestes campos. Ao clicar no campo para edição, aparece uma barra de formatação de texto em seu topo (negrito, títulos, listas, etc.).",
  },
  {
    alvo: "enviar",
    titulo: "Envio à coordenação",
    texto:
      "Ao terminar o preenchimento de todos os campos, clique em “Enviar à coordenação”. Atenção: esta ação é irreversível — depois dela o plano fica bloqueado para edição.",
  },
];

const PADDING = 6;

/**
 * Tour de onboarding da página de edição. No primeiro acesso do docente (o
 * "visto" persiste no banco, por oferta), esmaece a página e destaca uma região
 * por vez, medindo o retângulo do alvo (`data-tour`) e recortando um "buraco"
 * nítido entre quatro painéis borrados. `mostrar` já vem calculado do servidor.
 */
export function TutorialGuiado({
  token,
  mostrar,
  pedido = 0,
}: {
  token: string;
  mostrar: boolean;
  /**
   * Contador de pedidos de reexibição: cada incremento reabre o tour do
   * começo. É contador, e não booleano, para funcionar também quando o docente
   * pede o tour de novo na mesma visita em que ele já apareceu sozinho.
   */
  pedido?: number;
}) {
  const [ativo, setAtivo] = useState(false);
  const [passo, setPasso] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);

  // Liga só no cliente, após montar — evita acessar `window`/DOM no SSR.
  // Sempre do começo: o tour pode ser repetido a pedido do docente.
  useEffect(() => {
    if (mostrar || pedido > 0) {
      setPasso(0);
      setAtivo(true);
    }
  }, [mostrar, pedido]);

  const encerrar = useCallback(() => {
    setAtivo(false);
    // Persiste no banco; best-effort (se falhar, reaparece no próximo acesso).
    void marcarTutorialVisto(token);
  }, [token]);

  // Mede o alvo do passo atual (e o remede a cada scroll/resize).
  useEffect(() => {
    if (!ativo) return;
    const alvo = PASSOS[passo].alvo;
    if (!alvo) {
      setRect(null);
      return;
    }
    const el = document.querySelector(`[data-tour="${alvo}"]`);
    if (!el) {
      setRect(null);
      return;
    }
    el.scrollIntoView({ block: "center", behavior: "auto" });
    const medir = () => setRect(el.getBoundingClientRect());
    medir();
    window.addEventListener("resize", medir);
    window.addEventListener("scroll", medir, true);
    return () => {
      window.removeEventListener("resize", medir);
      window.removeEventListener("scroll", medir, true);
    };
  }, [ativo, passo]);

  // Setas do teclado e Esc para navegar/fechar.
  useEffect(() => {
    if (!ativo) return;
    function aoTeclar(e: KeyboardEvent) {
      if (e.key === "Escape") encerrar();
      else if (e.key === "ArrowRight") setPasso((p) => Math.min(p + 1, PASSOS.length - 1));
      else if (e.key === "ArrowLeft") setPasso((p) => Math.max(p - 1, 0));
    }
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [ativo, encerrar]);

  if (!ativo) return null;

  const ultimo = passo === PASSOS.length - 1;
  const { titulo, texto } = PASSOS[passo];

  // Retângulo do destaque, com folga, preso à viewport.
  const alvo = rect
    ? {
        top: Math.max(rect.top - PADDING, 0),
        left: Math.max(rect.left - PADDING, 0),
        width: rect.width + PADDING * 2,
        height: rect.height + PADDING * 2,
      }
    : null;

  // Caixa de texto: abaixo do alvo se couber, senão acima — sempre presa dentro
  // da viewport (com folga estimada). Sem alvo, centraliza (boas-vindas).
  const ALT_CAIXA = 290;
  const LARG_CAIXA = 416; // w-[26rem]
  const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);
  const estiloCaixa: React.CSSProperties = alvo
    ? {
        position: "fixed",
        left: clamp(alvo.left, 16, Math.max(window.innerWidth - LARG_CAIXA - 16, 16)),
        top: clamp(
          alvo.top + alvo.height + 12 < window.innerHeight * 0.6
            ? alvo.top + alvo.height + 12
            : alvo.top - ALT_CAIXA - 12,
          16,
          Math.max(window.innerHeight - ALT_CAIXA - 16, 16),
        ),
      }
    : {
        position: "fixed",
        left: "50%",
        top: "50%",
        transform: "translate(-50%, -50%)",
      };

  const painel = "fixed bg-ufsj-black/40 backdrop-blur-sm";

  return (
    <div className="fixed inset-0 z-[60]">
      {/* Painéis borrados ao redor do buraco (ou tela cheia, no passo de boas-vindas). */}
      {alvo ? (
        <>
          <div className={painel} style={{ top: 0, left: 0, width: "100vw", height: alvo.top }} />
          <div
            className={painel}
            style={{ top: alvo.top + alvo.height, left: 0, width: "100vw", bottom: 0 }}
          />
          <div
            className={painel}
            style={{ top: alvo.top, left: 0, width: alvo.left, height: alvo.height }}
          />
          <div
            className={painel}
            style={{
              top: alvo.top,
              left: alvo.left + alvo.width,
              right: 0,
              height: alvo.height,
            }}
          />
          <div
            className="pointer-events-none fixed rounded-lg ring-2 ring-ufsj-red"
            style={{ top: alvo.top, left: alvo.left, width: alvo.width, height: alvo.height }}
          />
        </>
      ) : (
        <div className={`${painel} inset-0`} />
      )}

      {/* Fechar tutorial — sempre no canto superior direito da viewport. */}
      <button
        type="button"
        onClick={encerrar}
        className={classesBotao({ tom: "claro", className: "fixed right-4 top-4 z-[62] bg-ufsj-black/50 backdrop-blur-sm hover:bg-ufsj-black/70" })}
      >
        Fechar tutorial
      </button>

      {/* Caixa de texto do passo. */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        style={estiloCaixa}
        className="z-[62] w-[26rem] max-w-[calc(100vw-2rem)] rounded-lg border border-ufsj-gray/30 bg-card p-5 text-ink shadow-xl"
      >
        <h2 className="text-xl font-bold text-accent">{titulo}</h2>
        <p className="mt-3 text-base leading-relaxed text-ink/80">{texto}</p>
        <div className="mt-5 flex items-center justify-between gap-3">
          <span className="text-sm text-ufsj-gray">
            {passo + 1} / {PASSOS.length}
          </span>
          <div className="flex gap-2">
            {passo > 0 && (
              <button
                type="button"
                onClick={() => setPasso((p) => Math.max(p - 1, 0))}
                className={classesBotao({ tamanho: "md" })}
              >
                Anterior
              </button>
            )}
            <button
              type="button"
              onClick={() => (ultimo ? encerrar() : setPasso((p) => p + 1))}
              className={classesBotao({ tamanho: "md" })}
            >
              {ultimo ? "Concluir" : "Próximo"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
