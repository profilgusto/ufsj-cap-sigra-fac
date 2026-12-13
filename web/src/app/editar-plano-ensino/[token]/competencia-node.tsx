"use client";

import { Node, mergeAttributes } from "@tiptap/core";
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from "@tiptap/react";

/**
 * Competência do PPC inserida pelo botão "Selecionar competências": um bloco
 * atômico, de leitura somente — o professor não edita o texto, só remove o card.
 *
 * No HTML salvo (e no PDF) vira um parágrafo comum com `data-competencia`, que
 * passa pela sanitização (ver `sanitizarHtmlEditor`) e volta a ser card quando o
 * plano é reaberto no editor.
 */
export const Competencia = Node.create({
  name: "competencia",
  group: "block",
  atom: true,
  selectable: true,
  draggable: false,
  // Vence o parágrafo comum, que também casaria com <p>.
  priority: 1000,

  addAttributes() {
    return { texto: { default: "" } };
  },

  parseHTML() {
    return [
      {
        tag: "p[data-competencia]",
        getAttrs: (el) => ({ texto: (el as HTMLElement).textContent ?? "" }),
      },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    return ["p", mergeAttributes(HTMLAttributes, { "data-competencia": "" }), node.attrs.texto];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CardCompetencia);
  },
});

function CardCompetencia({ node, deleteNode }: NodeViewProps) {
  return (
    <NodeViewWrapper className="group relative my-1 rounded-md border border-ufsj-gray/20 bg-ufsj-gray/10 py-2 pl-3 pr-12 text-sm leading-relaxed">
      <span>{node.attrs.texto}</span>
      {/* O campo das competências não é editável (só se escolhe no modal);
          mesmo assim o card pode ser removido por este botão. */}
      {(
        <button
          type="button"
          contentEditable={false}
          title="Remover competência"
          aria-label="Remover competência"
          onMouseDown={(e) => e.preventDefault()}
          onClick={deleteNode}
          className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded text-accent opacity-0 transition-opacity hover:bg-ufsj-red/10 focus-visible:opacity-100 group-hover:opacity-100"
        >
          <svg viewBox="0 0 16 16" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
            <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
          </svg>
        </button>
      )}
    </NodeViewWrapper>
  );
}
