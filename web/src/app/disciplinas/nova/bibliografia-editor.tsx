"use client";

import { useEffect, useRef, useState } from "react";
import type { ReferenciaBibliografica } from "@/db/schema";

/**
 * Editor de bibliografia: texto simples, uma referência por linha, com dois
 * recursos de formatação na seleção — negrito e itálico. A toolbar (B / I)
 * fica logo acima da caixa, alinhada à direita, para não cobrir o texto
 * (formatações via atalho além de B/I são bloqueadas; o colar entra como
 * texto puro).
 *
 * O conteúdo é serializado em `Segmento[][]` (uma linha = uma referência) e
 * enviado como JSON num <input type="hidden" name={name}>. Formato compatível
 * com `ReferenciaBibliografica` do banco.
 */
type Segmento = { texto: string; bold?: boolean; italic?: boolean };

function escapeHtml(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function normalizarSegmento(s: Segmento): Segmento {
  const out: Segmento = { texto: s.texto };
  if (s.bold) out.bold = true;
  if (s.italic) out.italic = true;
  return out;
}

/**
 * Converte a bibliografia do banco (`ReferenciaBibliografica[]`) para as duas
 * representações que o editor usa ao iniciar a edição: os `Segmento[][]` do
 * <input hidden> e o HTML injetado no contentEditable (uma <div> por linha).
 * Negrito e itálico são preservados.
 */
function refsParaSegmentos(refs: ReferenciaBibliografica[]): Segmento[][] {
  return refs.map((r) => r.segmentos.map(normalizarSegmento));
}

function refsParaHtml(refs: ReferenciaBibliografica[]): string {
  return refs
    .map(
      (r) =>
        "<div>" +
        r.segmentos
          .map((s) => {
            let t = escapeHtml(s.texto);
            if (s.bold) t = `<b>${t}</b>`;
            if (s.italic) t = `<i>${t}</i>`;
            return t;
          })
          .join("") +
        "</div>",
    )
    .join("");
}

function isBoldEl(el: HTMLElement): boolean {
  const tag = el.tagName;
  if (tag === "B" || tag === "STRONG") return true;
  const w = el.style.fontWeight;
  return w === "bold" || (/^\d+$/.test(w) && parseInt(w, 10) >= 600);
}

function isItalicEl(el: HTMLElement): boolean {
  const tag = el.tagName;
  if (tag === "I" || tag === "EM") return true;
  return el.style.fontStyle === "italic";
}

/** Percorre o DOM do contentEditable produzindo linhas de segmentos. */
function serializar(root: HTMLElement): Segmento[][] {
  const linhas: Segmento[][] = [];
  let atual: Segmento[] = [];
  const fecharLinha = () => {
    linhas.push(atual);
    atual = [];
  };

  const walk = (node: Node, bold: boolean, italic: boolean) => {
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) {
        const t = child.textContent ?? "";
        if (t) atual.push({ texto: t, bold, italic });
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as HTMLElement;
        const tag = el.tagName;
        if (tag === "BR") {
          fecharLinha();
          continue;
        }
        const negrito = bold || isBoldEl(el);
        const italico = italic || isItalicEl(el);
        if (tag === "DIV" || tag === "P") {
          if (atual.length) fecharLinha();
          walk(el, negrito, italico);
          fecharLinha();
        } else {
          walk(el, negrito, italico);
        }
      }
    }
  };

  walk(root, false, false);
  if (atual.length) fecharLinha();

  // Normaliza: junta segmentos adjacentes de mesma marcação, remove vazios,
  // apara sobras de espaço nas pontas da linha e descarta linhas em branco.
  return linhas
    .map((segs) => {
      const merged: Segmento[] = [];
      for (const s of segs) {
        const last = merged[merged.length - 1];
        if (last && !!last.bold === !!s.bold && !!last.italic === !!s.italic)
          last.texto += s.texto;
        else merged.push({ texto: s.texto, bold: s.bold, italic: s.italic });
      }
      if (merged.length) {
        merged[0].texto = merged[0].texto.replace(/^\s+/, "");
        merged[merged.length - 1].texto = merged[
          merged.length - 1
        ].texto.replace(/\s+$/, "");
      }
      return merged.filter((s) => s.texto.length > 0).map(normalizarSegmento);
    })
    .filter((segs) => segs.some((s) => s.texto.trim() !== ""));
}

export function BibliografiaEditor({
  name,
  placeholder,
  defaultRefs,
  dica,
}: {
  name: string;
  placeholder?: string;
  defaultRefs?: ReferenciaBibliografica[];
  /** Dica exibida ao lado dos botões, só quando o editor está em foco. */
  dica?: string;
}) {
  const editorRef = useRef<HTMLDivElement>(null);
  // Inicializa o <input hidden> já com a bibliografia existente (edição), para
  // que o valor submetido esteja correto mesmo sem nenhuma interação.
  const [value, setValue] = useState(() =>
    JSON.stringify(defaultRefs ? refsParaSegmentos(defaultRefs) : []),
  );
  const [vazio, setVazio] = useState(!defaultRefs?.length);

  // O contentEditable não é controlado pelo React; injetamos o HTML inicial uma
  // única vez, no mount, e deixamos o DOM ser a fonte da verdade daí em diante.
  useEffect(() => {
    const root = editorRef.current;
    if (root && defaultRefs?.length) {
      root.innerHTML = refsParaHtml(defaultRefs);
      sincronizar();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function sincronizar() {
    const root = editorRef.current;
    if (!root) return;
    setValue(JSON.stringify(serializar(root)));
    setVazio((root.textContent ?? "").trim() === "");
  }

  function aplicar(comando: "bold" | "italic") {
    document.execCommand(comando);
    sincronizar();
  }

  // `tabIndex={-1}` + `onMouseDown` com preventDefault mantêm o foco/seleção no
  // editor ao clicar num botão da toolbar (sem preventDefault o clique tiraria
  // o foco do contentEditable e a seleção seria perdida).
  const botaoCls =
    "rounded border border-ufsj-gray/40 bg-card px-2.5 py-1 text-sm text-ufsj-gray shadow-sm hover:border-ufsj-red hover:text-accent";

  return (
    // `group relative` ancora a toolbar flutuante e permite revelá-la só quando
    // o editor está em foco (:focus-within), sem usar estado React — evita
    // re-render no foco que roubaria a seleção do contentEditable.
    <div className="group relative">
      <input type="hidden" name={name} value={value} readOnly />

      {/*
        Toolbar FLUTUANTE, ancorada ao canto superior-direito e deslocada para
        cima (-translate-y-full) para pairar logo acima da caixa sem ocupar
        espaço no fluxo (não empurra o conteúdo). Some por padrão e aparece com
        esmaecimento quando o editor recebe foco.
      */}
      <div className="pointer-events-none absolute right-0 top-0 z-10 flex max-w-full -translate-y-full items-center gap-2 pb-1 opacity-0 transition-opacity duration-150 group-focus-within:pointer-events-auto group-focus-within:opacity-100">
        {dica && (
          <span className="truncate text-xs font-normal normal-case tracking-normal text-ufsj-gray/70">
            {dica}
          </span>
        )}
        <div className="flex shrink-0 gap-1">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Negrito (Ctrl/Cmd+B)"
            title="Negrito"
            onMouseDown={(e) => {
              e.preventDefault();
              aplicar("bold");
            }}
            className={`${botaoCls} font-bold`}
          >
            B
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Itálico (Ctrl/Cmd+I)"
            title="Itálico"
            onMouseDown={(e) => {
              e.preventDefault();
              aplicar("italic");
            }}
            className={`${botaoCls} italic`}
          >
            I
          </button>
        </div>
      </div>

      <div className="relative">
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          onInput={sincronizar}
          onPaste={(e) => {
            // Cola como texto puro — não traz formatação de fora.
            e.preventDefault();
            const texto = e.clipboardData.getData("text/plain");
            document.execCommand("insertText", false, texto);
          }}
          onKeyDown={(e) => {
            // Só negrito/itálico: bloqueia sublinhado por atalho.
            const k = e.key.toLowerCase();
            if ((e.ctrlKey || e.metaKey) && k === "u") {
              e.preventDefault();
            }
          }}
          // font-normal/text-sm/text-ink RESETAM a tipografia herdada do
          // rótulo (font-semibold text-xs uppercase). Sem isso o texto herda
          // "semibold" e o navegador o considera já em negrito, fazendo o botão
          // B DES-negritar em vez de negritar.
          className="min-h-[7rem] w-full resize-y overflow-auto whitespace-pre-wrap rounded border border-ufsj-gray/40 px-3 py-2 text-sm font-normal normal-case text-ink outline-none focus:border-ufsj-red"
        />

        {vazio && (
          <p className="pointer-events-none absolute left-3 top-2 text-ufsj-gray/60 normal-case">
            {placeholder}
          </p>
        )}
      </div>
    </div>
  );
}
