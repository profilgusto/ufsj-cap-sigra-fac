"use client";

import { classesBotao, type TomBotao } from "@/components/botao";

/**
 * Diálogo central de confirmação de uma ação em massa — o clique no botão
 * visível só abre isto; quem dispara de fato é `onConfirmar`.
 *
 * Quem usa costuma submeter um form via `requestSubmit()` no `onConfirmar`: um
 * `type="submit"` aqui dentro se desmontaria no mesmo clique que fecha o
 * diálogo, e o navegador cancelaria a submissão.
 */
export function ModalConfirmacao({
  titulo,
  children,
  rotuloConfirmar,
  tomConfirmar = "critico",
  itens,
  onCancelar,
  onConfirmar,
}: {
  titulo: string;
  /** Texto que explica o efeito da ação. */
  children: React.ReactNode;
  /** Lista opcional dos itens afetados, exibida (com rolagem) sob o texto. */
  itens?: string[];
  rotuloConfirmar: string;
  /** Cor da confirmação: vermelho por padrão, verde quando faz avançar. */
  tomConfirmar?: TomBotao;
  onCancelar: () => void;
  onConfirmar: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-ufsj-gray/40 p-4 backdrop-blur-sm"
      onClick={onCancelar}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md rounded-lg border border-ufsj-gray/30 bg-card p-6 text-ink shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-lg font-bold text-accent">{titulo}</h3>
        <p className="mt-3 text-sm leading-relaxed text-ink/80">{children}</p>
        {itens && itens.length > 0 && (
          <ul className="mt-3 max-h-56 list-disc space-y-0.5 overflow-y-auto rounded border border-ufsj-gray/20 py-2 pl-8 pr-3 text-sm text-ink">
            {itens.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onCancelar}
            className={classesBotao({ tamanho: "md" })}
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirmar}
            className={classesBotao({ tom: tomConfirmar, tamanho: "md" })}
          >
            {rotuloConfirmar}
          </button>
        </div>
      </div>
    </div>
  );
}
