"use client";

import { useActionState, useCallback, useEffect, useRef, useState } from "react";
import {
  EditorContent,
  useEditor,
  useEditorState,
  type ChainedCommands,
  type Editor,
} from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TextSelection } from "@tiptap/pm/state";
import { TableKit } from "@tiptap/extension-table";
import type { StatusOferta } from "@/db/schema";
import type { OfertaDoDocente } from "@/lib/oferta";
import { COMPETENCIA_NAO_SE_APLICA } from "@/lib/competencias";
import { enviarPlano, salvarRascunho, type EditarFormState } from "./actions";
import { AvisoCoedicao } from "./aviso-coedicao";
import { Recuo } from "./recuo";
import { Competencia } from "./competencia-node";
import { useAlteracoes } from "./alteracoes";
import { SeletorDisciplinas } from "./seletor-disciplinas";
import { TutorialGuiado } from "./tutorial-guiado";
import { PdfModal } from "@/components/pdf-preview";
import { classesBotao } from "@/components/botao";
import { DicaHover } from "@/components/dica-hover";
import { useToast } from "@/components/toast";
import { useDestaqueAlteracoes } from "@/components/guarda-alteracoes";

function BotaoBarra({
  onClick,
  ativo,
  disabled,
  children,
  title,
}: {
  onClick: () => void;
  ativo?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
  title: string;
}) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()} // não rouba o foco do editor
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`rounded px-2 py-1 text-sm disabled:cursor-default disabled:opacity-30 ${
        ativo ? "bg-ufsj-red text-ufsj-white" : "text-ufsj-gray hover:bg-ufsj-gray/10"
      }`}
    >
      {children}
    </button>
  );
}

/**
 * Botão de envio à coordenação. Enquanto faltar texto em algum dos campos
 * editáveis ele fica desabilitado e o hover explica, campo a campo, o que
 * impede o envio — um `title` não resolveria, porque elemento `disabled` não
 * dispara eventos de mouse (daí o `disabled:pointer-events-none` e a
 * `DicaHover` em volta, que é quem escuta o hover).
 */
function BotaoEnviar({
  faltantes,
  ocupado,
  enviando,
  onClick,
}: {
  faltantes: string[];
  ocupado: boolean;
  enviando: boolean;
  onClick: () => void;
}) {
  const botao = (
    <button
      type="button"
      data-tour="enviar"
      onClick={onClick}
      disabled={ocupado || faltantes.length > 0}
      className={classesBotao({
        tom: "critico",
        tamanho: "lg",
        className: "disabled:pointer-events-none",
      })}
    >
      {enviando ? "Enviando…" : "Enviar à coordenação"}
    </button>
  );

  if (ocupado || faltantes.length === 0) return botao;

  return (
    <DicaHover aviso={
      <>
        <p className="mb-1 font-medium text-accent">
          O plano ainda não pode ser enviado pois falta preencher:
        </p>
        <ul className="list-disc space-y-0.5 pl-4">
          {faltantes.map((campo) => (
            <li key={campo}>{campo}</li>
          ))}
        </ul>
      </>
    }>
      {botao}
    </DicaHover>
  );
}

/**
 * Roda um comando da barra reancorando a seleção no fim da transação.
 *
 * Depois de um "selecionar tudo + apagar", o Chromium deixa a seleção do DOM
 * na raiz do editor, e não dentro do parágrafo vazio. O comando até roda, mas
 * a digitação seguinte cai fora da estrutura recém-criada e o ProseMirror
 * reconstrói o documento a partir do DOM sem ela — era assim que a lista
 * sumia ao se digitar o primeiro item. Reafirmar a seleção na mesma transação
 * obriga o ProseMirror a sincronizar a seleção do DOM.
 */
function aplicar(editor: Editor, comando: (c: ChainedCommands) => ChainedCommands) {
  comando(editor.chain().focus())
    .command(({ tr, dispatch }) => {
      if (dispatch) tr.setSelection(TextSelection.near(tr.doc.resolve(tr.selection.from)));
      return true;
    })
    .run();
}

/** Textos das competências (cards) hoje presentes no campo. */
function textosInseridos(editor: Editor): string[] {
  const textos: string[] = [];
  editor.state.doc.descendants((node) => {
    if (node.type.name === "competencia") textos.push(node.attrs.texto as string);
  });
  return textos;
}

/**
 * Deixa no campo exatamente as competências escolhidas: remove os cards
 * desmarcados e acrescenta, ao final, os recém-marcados (na ordem do PPC). O
 * texto digitado pelo professor e os cards que continuam marcados não mudam de
 * lugar. Tudo numa transação só, para um único "desfazer".
 */
function sincronizarCompetencias(editor: Editor, selecionadas: string[]) {
  const { schema } = editor.state;
  const tipo = schema.nodes.competencia;
  const jaTem = new Set(textosInseridos(editor));
  const novas = selecionadas.filter((t) => !jaTem.has(t));
  const manter = new Set(selecionadas);

  editor
    .chain()
    .command(({ tr, state }) => {
      // Remove de trás para frente para as posições não se deslocarem.
      const remover: { from: number; to: number }[] = [];
      state.doc.descendants((node, pos) => {
        if (node.type === tipo && !manter.has(node.attrs.texto as string)) {
          remover.push({ from: pos, to: pos + node.nodeSize });
        }
      });
      for (const r of remover.reverse()) tr.delete(r.from, r.to);

      if (novas.length > 0) {
        const cards = novas.map((texto) => tipo.create({ texto }));
        const doc = tr.doc;
        const ultimo = doc.lastChild;
        const ultimoVazio =
          !!ultimo && ultimo.type.name === "paragraph" && ultimo.content.size === 0;
        if (ultimoVazio) {
          // Os cards entram antes do parágrafo vazio final, que segue para
          // o professor continuar digitando (sem acumular linhas em branco).
          tr.insert(doc.content.size - ultimo.nodeSize, cards);
        } else {
          tr.insert(doc.content.size, [...cards, schema.nodes.paragraph.create()]);
        }
      }
      return true;
    })
    .run();
}

function Separador() {
  return <span className="mx-1 self-stretch border-l border-ufsj-gray/20" aria-hidden />;
}

const svgBase = {
  width: 16,
  height: 16,
  viewBox: "0 0 16 16",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

function IconDesfazer() {
  return (
    <svg {...svgBase} aria-hidden>
      <path d="M3 8 h6.5 a3.5 3.5 0 1 1 0 7 H6" />
      <path d="M5.5 5 3 8 5.5 11" />
    </svg>
  );
}

function IconRefazer() {
  return (
    <svg {...svgBase} aria-hidden>
      <path d="M13 8 h-6.5 a3.5 3.5 0 1 0 0 7 H10" />
      <path d="M10.5 5 13 8 10.5 11" />
    </svg>
  );
}

function IconCitacao() {
  return (
    <svg {...svgBase} aria-hidden>
      <line x1="3" y1="3" x2="3" y2="13" strokeWidth={2} />
      <line x1="6.5" y1="5" x2="13" y2="5" />
      <line x1="6.5" y1="8" x2="13" y2="8" />
      <line x1="6.5" y1="11" x2="11" y2="11" />
    </svg>
  );
}

function IconLimparFormatacao() {
  return (
    <svg {...svgBase} aria-hidden>
      <path d="M3.5 4 h7 M7 4 v6" />
      <path d="M9.5 11 l3.5 3.5 M13 11 l-3.5 3.5" />
    </svg>
  );
}

function IconInserirTabela() {
  return (
    <svg {...svgBase} aria-hidden>
      <rect x="1.5" y="1.5" width="13" height="13" rx="1" />
      <line x1="1.5" y1="6" x2="14.5" y2="6" />
      <line x1="1.5" y1="10.5" x2="14.5" y2="10.5" />
      <line x1="6" y1="1.5" x2="6" y2="14.5" />
      <line x1="10.5" y1="1.5" x2="10.5" y2="14.5" />
    </svg>
  );
}

function IconAddLinha() {
  return (
    <svg {...svgBase} aria-hidden>
      <rect x="1.5" y="1.5" width="13" height="7" rx="1" />
      <line x1="1.5" y1="5" x2="14.5" y2="5" />
      <line x1="8" y1="10.5" x2="8" y2="14.5" />
      <line x1="5.5" y1="12.5" x2="10.5" y2="12.5" />
    </svg>
  );
}

function IconAddColuna() {
  return (
    <svg {...svgBase} aria-hidden>
      <rect x="1.5" y="1.5" width="7" height="13" rx="1" />
      <line x1="5" y1="1.5" x2="5" y2="14.5" />
      <line x1="10.5" y1="8" x2="14.5" y2="8" />
      <line x1="12.5" y1="6" x2="12.5" y2="10" />
    </svg>
  );
}

function IconDelLinha() {
  return (
    <svg {...svgBase} aria-hidden>
      <rect x="1.5" y="1.5" width="13" height="7" rx="1" />
      <line x1="1.5" y1="5" x2="14.5" y2="5" />
      <line x1="5.5" y1="12.5" x2="10.5" y2="12.5" />
    </svg>
  );
}

function IconDelColuna() {
  return (
    <svg {...svgBase} aria-hidden>
      <rect x="1.5" y="1.5" width="7" height="13" rx="1" />
      <line x1="5" y1="1.5" x2="5" y2="14.5" />
      <line x1="10.5" y1="8" x2="14.5" y2="8" />
    </svg>
  );
}

function IconMesclar() {
  return (
    <svg {...svgBase} aria-hidden>
      <rect x="1.5" y="4.5" width="13" height="7" rx="1" />
      <line x1="8" y1="4.5" x2="8" y2="11.5" strokeDasharray="1.5 1.5" />
      <path d="M3 8 h3.2 M4.8 6.5 6.3 8 4.8 9.5" />
      <path d="M13 8 h-3.2 M11.2 6.5 9.7 8 11.2 9.5" />
    </svg>
  );
}

function IconApagarTabela() {
  return (
    <svg {...svgBase} aria-hidden>
      <line x1="2.5" y1="4" x2="13.5" y2="4" />
      <path d="M6 4 V2.5 h4 V4" />
      <path d="M4 4 l0.7 10 h6.6 l0.7 -10" />
      <line x1="6.5" y1="6.5" x2="6.5" y2="12" />
      <line x1="9.5" y1="6.5" x2="9.5" y2="12" />
    </svg>
  );
}

/**
 * Modal do botão "Selecionar competências": lista as competências do PPC da
 * disciplina (numeração romana) e devolve as marcadas, na ordem do PPC.
 */
function ModalCompetencias({
  competencias,
  jaInseridas,
  onAdicionar,
  onFechar,
}: {
  competencias: string[];
  /** Textos já presentes no campo: abrem marcados. */
  jaInseridas: string[];
  onAdicionar: (selecionadas: string[]) => void;
  onFechar: () => void;
}) {
  const [marcadas, setMarcadas] = useState<Set<number>>(
    () =>
      new Set(
        competencias.flatMap((t, i) => (jaInseridas.includes(t) ? [i] : [])),
      ),
  );

  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      if (e.key === "Escape") onFechar();
    }
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [onFechar]);

  // Card que acabou de ser clicado (pulso de cor); zera ao fim da animação.
  const [piscando, setPiscando] = useState<number | null>(null);

  // Card recém-desmarcado com o mouse ainda em cima: sem o realce de hover, para
  // o fundo voltar ao tom de "não selecionado" já no clique. O hover retorna
  // quando o mouse sai do card.
  const [semHover, setSemHover] = useState<number | null>(null);

  function alternar(i: number) {
    setPiscando(i);
    setSemHover(marcadas.has(i) ? i : null);
    setMarcadas((atual) => {
      const novo = new Set(atual);
      if (novo.delete(i)) return novo;
      // "Não se Aplica" é exclusivo: marcá-lo limpa as demais e vice-versa.
      const coringa = competencias.indexOf(COMPETENCIA_NAO_SE_APLICA);
      if (i === coringa) novo.clear();
      else novo.delete(coringa);
      novo.add(i);
      return novo;
    });
  }

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-ufsj-gray/40 p-4 backdrop-blur-sm"
      onClick={onFechar}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-selecionar-competencias"
        className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-lg border border-ufsj-gray/30 bg-card p-6 text-ink shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="titulo-selecionar-competencias" className="text-lg font-bold text-accent">
          Selecionar competências
        </h3>
        <p className="mt-1 text-sm text-ufsj-gray">
          Marque as competências do PPC que a disciplina desenvolve. Cada uma será
          adicionada em uma linha ao final do campo.
        </p>
        <ul className="mt-4 space-y-2 overflow-y-auto pr-1 text-sm">
          {competencias.map((texto, i) => (
            <li key={texto}>
              {/* Card: neutro em repouso, mais escuro no hover; selecionado
                  (aria-pressed) mantém o tom escuro. */}
              <button
                type="button"
                aria-pressed={marcadas.has(i)}
                onClick={() => alternar(i)}
                onAnimationEnd={() => setPiscando(null)}
                onMouseLeave={() => setSemHover((atual) => (atual === i ? null : atual))}
                // Atenção: não deixe uma classe do Tailwind colada ao `${` — o
                // scanner não a reconhece e ela some do CSS de produção.
                className={[
                  "w-full cursor-pointer rounded-md border border-ufsj-gray/20 bg-card px-3 py-2.5 text-left leading-relaxed transition-colors aria-pressed:border-ufsj-gray/40 aria-pressed:bg-ufsj-gray/20",
                  semHover === i ? "" : "hover:bg-ufsj-gray/20",
                  piscando === i ? "card-clicado" : "",
                ].join(" ")}
              >
                {texto}
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-6 flex justify-center gap-2">
          <button
            type="button"
            onClick={onFechar}
            className={classesBotao({ tom: "critico-hover", tamanho: "md" })}
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() =>
              onAdicionar(competencias.filter((_, i) => marcadas.has(i)))
            }
            className={classesBotao({ tom: "info-hover", tamanho: "md" })}
          >
            Selecionar
          </button>
        </div>
      </div>
    </div>
  );
}

function Barra({ editor }: { editor: Editor | null }) {
  const [confirmandoApagarTabela, setConfirmandoApagarTabela] = useState(false);
  // Recalcula os estados "ligado" a cada transação (inclusive só mover o
  // cursor de linha), coisa que o `useEditor` sozinho não dispara no TipTap 3.
  const estado = useEditorState({
    editor,
    selector: ({ editor }) =>
      editor
        ? {
            bold: editor.isActive("bold"),
            italic: editor.isActive("italic"),
            underline: editor.isActive("underline"),
            paragraph: editor.isActive("paragraph"),
            h1: editor.isActive("heading", { level: 3 }),
            h2: editor.isActive("heading", { level: 4 }),
            blockquote: editor.isActive("blockquote"),
            orderedList: editor.isActive("orderedList"),
            bulletList: editor.isActive("bulletList"),
            table: editor.isActive("table"),
            canUndo: editor.can().undo(),
            canRedo: editor.can().redo(),
          }
        : null,
  });

  if (!editor || !estado) return null;
  return (
    <div className="relative flex flex-wrap gap-1 border-b border-ufsj-gray/20 p-1">
      <BotaoBarra
        title="Desfazer"
        disabled={!estado.canUndo}
        onClick={() => aplicar(editor, (c) => c.undo())}
      >
        <IconDesfazer />
      </BotaoBarra>
      <BotaoBarra
        title="Refazer"
        disabled={!estado.canRedo}
        onClick={() => aplicar(editor, (c) => c.redo())}
      >
        <IconRefazer />
      </BotaoBarra>
      <Separador />
      <BotaoBarra
        title="Negrito"
        ativo={estado.bold}
        onClick={() => aplicar(editor, (c) => c.toggleBold())}
      >
        <strong>B</strong>
      </BotaoBarra>
      <BotaoBarra
        title="Itálico"
        ativo={estado.italic}
        onClick={() => aplicar(editor, (c) => c.toggleItalic())}
      >
        <em>I</em>
      </BotaoBarra>
      <BotaoBarra
        title="Sublinhado"
        ativo={estado.underline}
        onClick={() => aplicar(editor, (c) => c.toggleUnderline())}
      >
        <u>U</u>
      </BotaoBarra>
      <BotaoBarra
        title="Limpar formatação"
        onClick={() => aplicar(editor, (c) => c.unsetAllMarks().clearNodes())}
      >
        <IconLimparFormatacao />
      </BotaoBarra>
      <Separador />
      {/* Os rótulos das seções já ocupam h1/h2 na tela e no PDF; por isso os
          cabeçalhos do conteúdo usam níveis 3 e 4, expostos ao professor como
          H1/H2 (já previstos na sanitização e no CSS do editor e do PDF). */}
      <BotaoBarra
        title="Texto padrão"
        ativo={estado.paragraph}
        onClick={() => aplicar(editor, (c) => c.setParagraph())}
      >
        ¶
      </BotaoBarra>
      <BotaoBarra
        title="Cabeçalho"
        ativo={estado.h1}
        onClick={() => aplicar(editor, (c) => c.toggleHeading({ level: 3 }))}
      >
        H1
      </BotaoBarra>
      <BotaoBarra
        title="Subcabeçalho"
        ativo={estado.h2}
        onClick={() => aplicar(editor, (c) => c.toggleHeading({ level: 4 }))}
      >
        H2
      </BotaoBarra>
      <BotaoBarra
        title="Citação"
        ativo={estado.blockquote}
        onClick={() => aplicar(editor, (c) => c.toggleBlockquote())}
      >
        <IconCitacao />
      </BotaoBarra>
      <Separador />
      <BotaoBarra
        title="Lista numerada"
        ativo={estado.orderedList}
        onClick={() => aplicar(editor, (c) => c.toggleOrderedList())}
      >
        1.
      </BotaoBarra>
      <BotaoBarra
        title="Lista com marcadores"
        ativo={estado.bulletList}
        onClick={() => aplicar(editor, (c) => c.toggleBulletList())}
      >
        •
      </BotaoBarra>
      <Separador />
      <BotaoBarra
        title="Inserir tabela 3×3"
        onClick={() =>
          aplicar(editor, (c) => c.insertTable({ rows: 3, cols: 3, withHeaderRow: true }))
        }
      >
        <IconInserirTabela />
      </BotaoBarra>
      {estado.table && (
        <>
          <BotaoBarra title="Adicionar linha abaixo" onClick={() => aplicar(editor, (c) => c.addRowAfter())}>
            <IconAddLinha />
          </BotaoBarra>
          <BotaoBarra title="Adicionar coluna à direita" onClick={() => aplicar(editor, (c) => c.addColumnAfter())}>
            <IconAddColuna />
          </BotaoBarra>
          <BotaoBarra title="Apagar linha" onClick={() => aplicar(editor, (c) => c.deleteRow())}>
            <IconDelLinha />
          </BotaoBarra>
          <BotaoBarra title="Apagar coluna" onClick={() => aplicar(editor, (c) => c.deleteColumn())}>
            <IconDelColuna />
          </BotaoBarra>
          <BotaoBarra title="Mesclar células selecionadas" onClick={() => aplicar(editor, (c) => c.mergeCells())}>
            <IconMesclar />
          </BotaoBarra>
          <BotaoBarra title="Apagar tabela" onClick={() => setConfirmandoApagarTabela(true)}>
            <IconApagarTabela />
          </BotaoBarra>
        </>
      )}
      {confirmandoApagarTabela && estado.table && (
        <div
          role="dialog"
          aria-label="Confirmar apagar tabela"
          className="absolute right-1 top-full z-20 mt-1 w-56 rounded-md border border-ufsj-gray/30 bg-card p-3 text-sm text-ink shadow-lg"
        >
          <p>Deseja realmente apagar a tabela?</p>
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setConfirmandoApagarTabela(false)}
              className="rounded px-2 py-1 text-ufsj-gray hover:bg-ufsj-gray/10"
            >
              Cancelar
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                aplicar(editor, (c) => c.deleteTable());
                setConfirmandoApagarTabela(false);
              }}
              className={classesBotao({ tom: "critico", tamanho: "xs" })}
            >
              Apagar
            </button>
          </div>
        </div>
      )}
      {estado.table ? (
        <span className="ml-auto self-center px-2 text-xs text-ufsj-gray/70">
          <kbd>Tab</kbd> vai à próxima célula · selecione várias células para mesclar
        </span>
      ) : (
        (estado.orderedList || estado.bulletList) && (
          <span className="ml-auto self-center px-2 text-xs text-ufsj-gray/70">
            <kbd>Tab</kbd> aumenta o recuo · <kbd>Shift</kbd>+<kbd>Tab</kbd> reduz
          </span>
        )
      )}
    </div>
  );
}

/**
 * Barra do campo "Competências e Habilidades": sem formatação nem digitação
 * livre, só o botão que abre a lista de competências do PPC.
 */
function BarraCompetencias({
  editor,
  competencias,
}: {
  editor: Editor | null;
  competencias: string[];
}) {
  const [aberto, setAberto] = useState(false);
  if (!editor) return null;
  return (
    <div className="flex items-center border-b border-ufsj-gray/20 p-1.5">
      <button
        type="button"
        onClick={() => setAberto(true)}
        title="Escolher competências do PPC"
        className={classesBotao({ tom: "neutro", tamanho: "xs" })}
      >
        Selecionar competências
      </button>
      {aberto && (
        <ModalCompetencias
          competencias={competencias}
          jaInseridas={textosInseridos(editor)}
          onFechar={() => setAberto(false)}
          onAdicionar={(selecionadas) => {
            sincronizarCompetencias(editor, selecionadas);
            setAberto(false);
          }}
        />
      )}
    </div>
  );
}

// Fora do componente de propósito: o `useEditor` compara as opções a cada
// render e, se `editorProps` for um objeto novo, refaz `view.setProps` +
// `updateState` — trabalho à toa a cada tecla digitada, já que estas opções
// são fixas.
const PROPS_EDITOR = {
  attributes: {
    class:
      "editor-rico min-h-32 max-h-96 overflow-y-auto p-3 focus:outline-none [&_table]:mx-auto [&_table]:border-collapse [&_td]:border [&_td]:border-ufsj-gray/40 [&_td]:p-1 [&_th]:border [&_th]:border-ufsj-gray/40 [&_th]:p-1 [&_th]:bg-ufsj-gray/10 [&_th]:font-normal",
  },
};

const PROPS_EDITOR_SELECAO = {
  attributes: {
    class: "editor-rico max-h-96 overflow-y-auto p-3 focus:outline-none",
  },
};

const EXTENSOES = [StarterKit, TableKit, Recuo, Competencia];

function CampoRico({
  rotulo,
  dica,
  name,
  inicial,
  onChange,
  dataTour,
  competencias,
}: {
  rotulo: string;
  dica?: string;
  name: string;
  inicial: string;
  onChange: (name: string, html: string) => void;
  dataTour?: string;
  /** Competências do PPC para o botão "Selecionar competências" (só Civil). */
  competencias?: string[];
}) {
  // Com `competencias` o campo não aceita digitação: só os cards escolhidos no
  // modal (o texto antigo, escrito à mão, aparece mas não se edita).
  const porSelecao = competencias !== undefined;
  const editor = useEditor({
    extensions: EXTENSOES,
    content: inicial,
    editable: !porSelecao,
    immediatelyRender: false,
    onUpdate: ({ editor }) => onChange(name, editor.getHTML()),
    editorProps: porSelecao ? PROPS_EDITOR_SELECAO : PROPS_EDITOR,
  });
  const vazio = useEditorState({
    editor,
    selector: ({ editor }) => !editor || !temTexto(editor.getHTML()),
  });

  return (
    <div data-tour={dataTour}>
      <h2 className="font-bold uppercase">{rotulo}</h2>
      {dica && <p className="mb-2 text-sm text-ufsj-gray">{dica}</p>}
      <div className="rounded-lg border border-ufsj-gray/40 bg-card">
        {porSelecao ? (
          <BarraCompetencias editor={editor} competencias={competencias} />
        ) : (
          <Barra editor={editor} />
        )}
        {porSelecao && vazio && (
          <p className="px-3 pt-3 text-sm text-ufsj-gray/70">
            Nenhuma competência selecionada.
          </p>
        )}
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}

/**
 * Um editor vazio devolve HTML como `<p></p>`; este helper descarta as tags e
 * as entidades de espaço para saber se o docente digitou algum texto de fato.
 */
function temTexto(html: string): boolean {
  return html.replace(/<[^>]*>/g, "").replace(/&nbsp;|&#160;/gi, " ").trim().length > 0;
}

/**
 * Um campo do plano já submetido, em somente leitura: o HTML vem do banco já
 * sanitizado pela action de envio, e é renderizado com as mesmas regras
 * visuais do editor (`.editor-rico`) para bater com o que o docente escreveu.
 */
function SecaoSubmetida({ titulo, html }: { titulo: string; html: string }) {
  return (
    <section>
      <h3 className="mb-2 border-b border-ufsj-gray/30 pb-1 font-bold uppercase">
        {titulo}
      </h3>
      {temTexto(html) ? (
        <div
          className="editor-rico leading-relaxed [&_table]:my-2 [&_table]:border-collapse [&_td]:border [&_td]:border-ufsj-gray/40 [&_td]:p-1 [&_th]:border [&_th]:border-ufsj-gray/40 [&_th]:p-1"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      ) : (
        <p className="italic text-ufsj-gray/70">Não preenchido.</p>
      )}
    </section>
  );
}

/**
 * Rótulo e cores da situação do plano. As classes de `card` tingem o card de
 * "Status Plano" por inteiro; `texto` colore o rótulo livre no meio dele.
 */
const ESTILO_STATUS: Record<
  StatusOferta,
  { rotulo: string; card: string; texto: string }
> = {
  aguardando_link: {
    rotulo: "Aguardando link",
    card: "border-ufsj-gray/30 bg-ufsj-gray/10",
    texto: "text-ufsj-gray",
  },
  link_enviado: {
    rotulo: "Link enviado",
    card: "border-blue-400/40 bg-blue-400/10",
    texto: "text-blue-700 dark:text-blue-300",
  },
  // Da abertura do link até o envio à coordenação é tudo a mesma etapa para o
  // docente: ele está preenchendo o plano pela primeira vez. A distinção entre
  // "aberto" e "rascunho salvo" só diz algo à coordenação — e o carimbo do
  // último rascunho já aparece no próprio botão "Salvar rascunho".
  link_aberto: {
    rotulo: "Primeiro preenchimento",
    card: "border-cyan-400/40 bg-cyan-400/10",
    texto: "text-cyan-700 dark:text-cyan-300",
  },
  em_preenchimento: {
    rotulo: "Primeiro preenchimento",
    card: "border-cyan-400/40 bg-cyan-400/10",
    texto: "text-cyan-700 dark:text-cyan-300",
  },
  aguardando_revisao: {
    rotulo: "Aguardando análise",
    card: "border-indigo-500/40 bg-indigo-500/10",
    texto: "text-indigo-700 dark:text-indigo-300",
  },
  em_revisao: {
    rotulo: "Em revisão — ajustes solicitados",
    card: "border-orange-400/40 bg-orange-400/10",
    texto: "text-orange-700 dark:text-orange-300",
  },
  finalizado: {
    rotulo: "Plano validado pela coordenação",
    card: "border-green-500/40 bg-green-500/10",
    texto: "text-green-700 dark:text-green-300",
  },
  // Aprovação e coleta para assinatura são trâmites da coordenação: para o
  // docente o plano continua simplesmente validado.
  aprovado: {
    rotulo: "Plano validado pela coordenação",
    card: "border-green-500/40 bg-green-500/10",
    texto: "text-green-700 dark:text-green-300",
  },
  coletado_assinatura: {
    rotulo: "Plano validado pela coordenação",
    card: "border-green-500/40 bg-green-500/10",
    texto: "text-green-700 dark:text-green-300",
  },
};

export function EditorPlano({
  token,
  previewHref,
  inicial,
  status,
  bloqueado,
  rascunhoSalvoEm,
  enviadoEm,
  parecerRevisao,
  disciplinas,
  competenciasPpc,
  ofertaAtual,
  docentes,
  mostrarTutorial,
  bibliografia,
  children,
}: {
  /** Competências do PPC da disciplina (só Engenharia Civil). */
  competenciasPpc?: string[];
  token: string;
  previewHref: string;
  inicial: {
    /** Presente só nos cursos que usam a seção (ex.: Engenharia Civil). */
    competenciasHabilidades?: string;
    conteudoProgramatico: string;
    metodologiaEnsino: string;
    controleFreqAvaliacao: string;
  };
  status: StatusOferta;
  bloqueado: boolean;
  /** Último rascunho salvo ("06/08/26 às 13:41"), já no fuso de Brasília. */
  rascunhoSalvoEm: string | null;
  /** Envio à coordenação, no mesmo formato curto. */
  enviadoEm: string | null;
  /** Parecer da coordenação quando o plano foi devolvido (status em_revisao). */
  parecerRevisao: string | null;
  disciplinas: OfertaDoDocente[];
  ofertaAtual: string;
  docentes: string[];
  mostrarTutorial: boolean;
  /** Bibliografias, renderizadas no servidor e exibidas após os campos (ordem do PDF). */
  bibliografia: React.ReactNode;
  /** Ementa e objetivos da disciplina, renderizados no servidor abaixo da barra. */
  children: React.ReactNode;
}) {
  const [valores, setValores] = useState(inicial);
  // Etapas do modal de envio: confirmação → recibo (com o PDF comprovante) →
  // agradecimento. `null` mantém o modal fechado.
  const [faseEnvio, setFaseEnvio] = useState<
    null | "confirmar" | "enviado" | "obrigado"
  >(null);
  // No agradecimento a mensagem muda conforme o docente tenha baixado ou não o
  // comprovante.
  const [baixouComprovante, setBaixouComprovante] = useState(false);
  // Repetição do tour a pedido do docente: guarda a posição do clique para
  // abrir a confirmação junto ao ponteiro.
  const [confirmarTutorial, setConfirmarTutorial] = useState<
    { x: number; y: number } | null
  >(null);
  const [pedidoTutorial, setPedidoTutorial] = useState(0);
  // URL da prévia aberta no modal. Guarda a href com um sufixo de tempo para
  // que cada abertura regenere o PDF em vez de reaproveitar cache.
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const abrirPreview = useCallback(
    () =>
      setPreviewUrl(
        `${previewHref}${previewHref.includes("?") ? "&" : "?"}t=${Date.now()}`,
      ),
    [previewHref],
  );
  // A prévia é gerada a partir do que está gravado no banco, então o clique
  // salva o rascunho primeiro e só abre o PDF quando a gravação confirma.
  const [previewPendente, setPreviewPendente] = useState(false);
  const { marcarSujo } = useAlteracoes();
  // Depois do aviso de troca de disciplina, "Salvar rascunho" chama atenção.
  const destacarSalvar = useDestaqueAlteracoes();
  const onChange = (name: string, html: string) => {
    setValores((v) => ({ ...v, [name]: html }));
    // O TipTap só dispara onUpdate em edição de fato, não ao carregar o
    // conteúdo inicial. Desfazer até o texto original mantém a marca — um
    // aviso a mais é preferível a um descarte silencioso.
    marcarSujo(true);
  };

  // Só libera o envio quando os três campos editáveis têm algum texto — antes
  // disso o plano estaria incompleto para a coordenação.
  const camposFaltantes = [
    valores.competenciasHabilidades !== undefined &&
      !temTexto(valores.competenciasHabilidades) &&
      "Competências e Habilidades",
    !temTexto(valores.conteudoProgramatico) && "Conteúdo Programático",
    !temTexto(valores.metodologiaEnsino) && "Metodologia de Ensino",
    !temTexto(valores.controleFreqAvaliacao) &&
      "Controle de Frequência e Critérios de Avaliação",
  ].filter((campo): campo is string => typeof campo === "string");

  const [stateSalvar, salvarAction, salvando] = useActionState<EditarFormState, FormData>(
    salvarRascunho.bind(null, token),
    undefined,
  );
  const [stateEnviar, enviarAction, enviando] = useActionState<EditarFormState, FormData>(
    enviarPlano.bind(null, token),
    undefined,
  );

  const state = stateEnviar ?? stateSalvar;

  // Abre a prévia na transição de "salvando" para parado — só assim se tem
  // certeza de que o PDF será montado com o texto recém-gravado. Se a gravação
  // falhar, fica o toast de erro e a prévia não abre (mostraria dados velhos).
  const salvandoAnterior = useRef(false);
  useEffect(() => {
    if (salvandoAnterior.current && !salvando && previewPendente) {
      setPreviewPendente(false);
      if (stateSalvar?.ok) abrirPreview();
    }
    salvandoAnterior.current = salvando;
  }, [salvando, previewPendente, stateSalvar, abrirPreview]);

  // Gravou (rascunho ou envio): não há mais nada a perder ao trocar de plano.
  useEffect(() => {
    if (state?.ok) marcarSujo(false);
  }, [state, marcarSujo]);

  // O resultado de salvar/enviar aparece como toast no topo da viewport — o
  // padrão de notificação da aplicação —, e não como faixa fixa na barra.
  // Cada resultado é um objeto novo, então repetir a ação renova o aviso.
  const { notificar, toast } = useToast();
  useEffect(() => {
    if (!state) return;
    notificar(state.ok ? state.mensagem : state.erro, state.ok ? "sucesso" : "erro");
  }, [state, notificar]);

  // Só avança/fecha o modal depois que o envio conclui. Fechá-lo no onClick do
  // botão desmontava o próprio botão com `formAction` antes de o React
  // despachar a submissão do form — a action `enviarPlano` nunca rodava e o
  // status não mudava. Em caso de erro o modal sai e revela o toast; no
  // sucesso ele passa ao recibo com o PDF comprovante.
  useEffect(() => {
    if (!stateEnviar) return;
    setFaseEnvio(stateEnviar.ok ? "enviado" : null);
  }, [stateEnviar]);

  // Reflete na hora o que a action acabou de gravar; sem isso o selo só
  // mudaria após um recarregamento (o `status` vem do render do servidor).
  // Salvar rascunho durante uma revisão devolvida mantém "em_revisao".
  const statusEfetivo: StatusOferta = stateEnviar?.ok
    ? "aguardando_revisao"
    : stateSalvar?.ok
      ? status === "em_revisao"
        ? "em_revisao"
        : "em_preenchimento"
      : status;

  // Mesma ideia do selo: o carimbo dentro do botão passa a valer assim que a
  // action responde, sem esperar um recarregamento da página.
  const salvoEm = stateSalvar?.ok ? (stateSalvar.salvoEm ?? null) : rascunhoSalvoEm;
  const envioEm = stateEnviar?.ok ? (stateEnviar.enviadoEm ?? null) : enviadoEm;

  return (
    <>
      <div className="border-b border-ufsj-gray/20 bg-surface shadow-sm">
        <div className="mx-auto max-w-4xl space-y-3 px-6 py-3" data-tour="topo">
          {bloqueado && (
            <p className="rounded border border-green-300 bg-green-50 px-4 py-2 text-sm text-green-800 dark:border-green-500/40 dark:bg-green-500/10 dark:text-green-300">
              Este plano já foi enviado à coordenação e não pode mais ser
              editado. Em caso de necessidade de correção, entre em contato com
              a coordenação do curso.
            </p>
          )}

          {!bloqueado && <AvisoCoedicao token={token} />}

          {status === "em_revisao" && parecerRevisao && (
            <div className="rounded border border-orange-300 bg-orange-50 px-4 py-3 text-sm text-orange-900 dark:border-orange-500/40 dark:bg-orange-500/10 dark:text-orange-200">
              <p className="font-semibold">A coordenação solicitou ajustes:</p>
              <p className="mt-1 whitespace-pre-wrap">{parecerRevisao}</p>
              <p className="mt-2 text-xs text-orange-800/80 dark:text-orange-200/70">
                Corrija os pontos indicados e envie novamente à coordenação.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <SeletorDisciplinas disciplinas={disciplinas} ofertaAtual={ofertaAtual} />
            <div className="flex h-full flex-col rounded-lg border border-ufsj-gray/20 bg-ufsj-gray/5 px-3 py-1.5">
              <span className="text-[10px] font-medium uppercase tracking-wide text-ufsj-gray">
                {docentes.length > 1 ? "Docentes" : "Docente"}
              </span>
              <span className="mt-0.5 text-sm text-ink">{docentes.join(" · ")}</span>
            </div>
            <div
              className={`flex h-full flex-col rounded-lg border px-3 py-1.5 ${ESTILO_STATUS[statusEfetivo].card}`}
            >
              <span className="text-[10px] font-medium uppercase tracking-wide text-ufsj-gray">
                Status Plano
              </span>
              <span
                className={`mt-0.5 flex flex-1 items-center justify-center gap-1.5 text-sm font-medium ${ESTILO_STATUS[statusEfetivo].texto}`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
                {ESTILO_STATUS[statusEfetivo].rotulo}
              </span>
              {statusEfetivo === "aguardando_revisao" && envioEm && (
                <span className="text-center text-[10px] leading-tight text-ufsj-gray">
                  Enviado em {envioEm}
                </span>
              )}
            </div>
          </div>

          {/* items-stretch: a linha do carimbo cresce o botão de rascunho e os
              demais acompanham a altura, mantendo a barra alinhada. */}
          <form className="flex flex-wrap items-stretch justify-center gap-3">
            {valores.competenciasHabilidades !== undefined && (
              <input type="hidden" name="competenciasHabilidades" value={valores.competenciasHabilidades} />
            )}
            <input type="hidden" name="conteudoProgramatico" value={valores.conteudoProgramatico} />
            <input type="hidden" name="metodologiaEnsino" value={valores.metodologiaEnsino} />
            <input type="hidden" name="controleFreqAvaliacao" value={valores.controleFreqAvaliacao} />

            {bloqueado ? (
              <button
                type="button"
                onClick={abrirPreview}
                className={classesBotao({ tamanho: "lg" })}
              >
                Visualizar PDF do plano enviado
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={(e) =>
                    setConfirmarTutorial((c) =>
                      c ? null : { x: e.clientX, y: e.clientY },
                    )
                  }
                  aria-label="Refazer o tutorial de preenchimento"
                  title="Refazer o tutorial de preenchimento"
                  className={classesBotao({
                    tamanho: "icone",
                    className: "h-auto w-14 text-2xl",
                  })}
                >
                  ?
                </button>
                <button
                  formAction={salvarAction}
                  disabled={salvando || enviando}
                  className={classesBotao({
                    tom: destacarSalvar ? "confirmar" : "neutro",
                    tamanho: "lg",
                  })}
                >
                  <span className="flex flex-col items-center">
                    <span>{salvando ? "Salvando…" : "Salvar rascunho"}</span>
                    {salvoEm && (
                      <span className="text-[10px] font-normal leading-tight text-ufsj-gray/70">
                        Salvo em {salvoEm}
                      </span>
                    )}
                  </span>
                </button>
                <button
                  formAction={salvarAction}
                  onClick={() => setPreviewPendente(true)}
                  disabled={salvando || enviando}
                  title="Salva o rascunho e mostra o PDF resultante, sobreposto à página"
                  className={classesBotao({ tamanho: "lg" })}
                >
                  {previewPendente && salvando
                    ? "Salvando…"
                    : "Visualizar prévia do PDF"}
                </button>
                <BotaoEnviar
                  faltantes={camposFaltantes}
                  ocupado={salvando || enviando}
                  enviando={enviando}
                  onClick={() => setFaseEnvio("confirmar")}
                />
              </>
            )}
          </form>
        </div>
      </div>

      {toast}

      <div className="mx-auto max-w-4xl space-y-8 px-6 py-8">
        {children}

        {bloqueado && (
          <div>
            <h2 className="font-bold uppercase">Plano de ensino submetido</h2>
            <section className="mt-2 rounded-lg border border-ufsj-gray/30 bg-card shadow-sm">
              <div className="space-y-8 px-5 py-5 text-sm">
                {inicial.competenciasHabilidades !== undefined && (
                  <SecaoSubmetida
                    titulo="Competências e Habilidades"
                    html={inicial.competenciasHabilidades}
                  />
                )}
                <SecaoSubmetida
                  titulo="Conteúdo Programático"
                  html={inicial.conteudoProgramatico}
                />
                <SecaoSubmetida
                  titulo="Metodologia de Ensino"
                  html={inicial.metodologiaEnsino}
                />
                <SecaoSubmetida
                  titulo="Controle de Frequência e Critérios de Avaliação"
                  html={inicial.controleFreqAvaliacao}
                />
              </div>
            </section>
          </div>
        )}

        {!bloqueado && (
          <div className="space-y-8">
            {inicial.competenciasHabilidades !== undefined && (
              <CampoRico
                rotulo="Competências e Habilidades"
                dica="Selecione, na lista do PPC, as competências que o aluno deverá desenvolver ao longo desta disciplina."
                name="competenciasHabilidades"
                inicial={inicial.competenciasHabilidades}
                competencias={competenciasPpc?.length ? competenciasPpc : undefined}
                onChange={onChange}
              />
            )}
            <CampoRico
              rotulo="Conteúdo Programático"
              dica="Liste os tópicos e assuntos que serão abordados ao longo da disciplina, na ordem em que serão trabalhados. Ex.: Unidade I — Introdução (conceitos básicos, histórico); Unidade II — Fundamentos (definições, teoremas); Unidade III — Aplicações (estudos de caso)."
              name="conteudoProgramatico"
              inicial={inicial.conteudoProgramatico}
              onChange={onChange}
              dataTour="editor"
            />
            <CampoRico
              rotulo="Metodologia de Ensino"
              dica="Descreva como o conteúdo será trabalhado: estratégias, recursos e atividades. Ex.: aulas expositivas dialogadas, listas de exercícios, seminários, trabalhos em grupo, estudos dirigidos, uso de laboratório e do ambiente virtual de aprendizagem."
              name="metodologiaEnsino"
              inicial={inicial.metodologiaEnsino}
              onChange={onChange}
            />
            <CampoRico
              rotulo="Controle de Frequência e Critérios de Avaliação"
              dica="Informe como a frequência será registrada e como a nota final será composta, com os pesos de cada avaliação. Ex.: chamada nominal a cada aula; média = 2 provas (60%) + trabalhos e listas (40%); aprovação com nota ≥ 6,0 e frequência ≥ 75%. Se houver prova substitutiva, indique quem pode realizá-la e a nota mínima exigida."
              name="controleFreqAvaliacao"
              inicial={inicial.controleFreqAvaliacao}
              onChange={onChange}
            />
          </div>
        )}

        {bibliografia}
      </div>

      {faseEnvio && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ufsj-gray/40 p-4 backdrop-blur-sm"
          onPointerDown={(e) => {
            // Depois do envio o fluxo segue pelos botões do próprio modal:
            // clicar fora só fecha enquanto ainda é possível cancelar.
            if (e.target === e.currentTarget && faseEnvio === "confirmar" && !enviando)
              setFaseEnvio(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-confirmar-envio"
            className="w-full max-w-lg rounded-lg border border-ufsj-gray/30 bg-card p-6 text-ink shadow-xl"
          >
            {faseEnvio === "confirmar" && (
              <>
                <h2
                  id="titulo-confirmar-envio"
                  className="text-lg font-bold text-accent"
                >
                  Enviar plano à coordenação?
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-ink/80">
                  Esta ação é <strong>irreversível</strong>. Após o envio, o
                  plano fica bloqueado e você{" "}
                  <strong>não poderá mais editá-lo</strong>. Revise todos os
                  campos antes de confirmar; se precisar corrigir algo depois,
                  será necessário contatar a coordenação do curso.
                </p>
                <div className="mt-6 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setFaseEnvio(null)}
                    disabled={enviando}
                    className={classesBotao({ tamanho: "md" })}
                  >
                    Cancelar
                  </button>
                  {/* Form próprio do modal: ele é renderizado fora do form da
                      barra de ações, então carrega seus próprios campos ocultos
                      para que a action de envio receba o conteúdo atual do
                      editor. */}
                  <form action={enviarAction}>
                    {valores.competenciasHabilidades !== undefined && (
                      <input type="hidden" name="competenciasHabilidades" value={valores.competenciasHabilidades} />
                    )}
                    <input type="hidden" name="conteudoProgramatico" value={valores.conteudoProgramatico} />
                    <input type="hidden" name="metodologiaEnsino" value={valores.metodologiaEnsino} />
                    <input type="hidden" name="controleFreqAvaliacao" value={valores.controleFreqAvaliacao} />
                    <button
                      type="submit"
                      disabled={enviando}
                      className={classesBotao({ tom: "critico", tamanho: "md" })}
                    >
                      {enviando ? "Enviando…" : "Confirmar envio"}
                    </button>
                  </form>
                </div>
              </>
            )}

            {faseEnvio === "enviado" && (
              <>
                <h2
                  id="titulo-confirmar-envio"
                  className="text-lg font-bold text-accent"
                >
                  Plano enviado à coordenação
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-ink/80">
                  O plano de ensino foi enviado à coordenação
                  {envioEm ? ` em ${envioEm}` : ""}. Deseja baixar o PDF do
                  plano com a data desta submissão e todo o histórico de envios?
                  Este PDF pode ser usado como <strong>comprovante de
                  submissão</strong>.
                </p>
                <div className="mt-6 flex justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setBaixouComprovante(false);
                      setFaseEnvio("obrigado");
                    }}
                    className={classesBotao({ tamanho: "md" })}
                  >
                    Não
                  </button>
                  {/* O nome do arquivo e o anexo vêm do Content-Disposition da
                      rota de prévia (?download), que já carimba o histórico. */}
                  <a
                    href={`${previewHref}${previewHref.includes("?") ? "&" : "?"}download=1&t=${Date.now()}`}
                    download
                    onClick={() => {
                      setBaixouComprovante(true);
                      setFaseEnvio("obrigado");
                    }}
                    className={classesBotao({ tom: "confirmar", tamanho: "md" })}
                  >
                    Baixar
                  </a>
                </div>
              </>
            )}

            {faseEnvio === "obrigado" && (
              <>
                <h2
                  id="titulo-confirmar-envio"
                  className="text-lg font-bold text-accent"
                >
                  Obrigado por preencher o plano de ensino
                </h2>
                {!baixouComprovante && (
                  <p className="mt-3 text-sm leading-relaxed text-ink/80">
                    Você ainda pode baixar o PDF na página de edição do plano de
                    ensino, no botão{" "}
                    <strong>“Visualizar PDF do plano enviado”</strong>.
                  </p>
                )}
                <div className="mt-6 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setFaseEnvio(null)}
                    className={classesBotao({ tom: "confirmar", tamanho: "md" })}
                  >
                    Ok
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {previewUrl && (
        <PdfModal
          url={previewUrl}
          downloadHref={`${previewUrl}&download=1`}
          titulo={bloqueado ? "PDF do plano enviado" : "Prévia do PDF do plano"}
          subtitulo="Gerado com os dados já salvos do plano."
          onClose={() => setPreviewUrl(null)}
        />
      )}

      {/* Confirmação junto ao ponteiro, sobre um véu que fecha ao clicar fora.
          Presa dentro da viewport para não vazar pelas bordas. */}
      {confirmarTutorial && (
        <div
          className="fixed inset-0 z-50"
          onPointerDown={() => setConfirmarTutorial(null)}
        >
          <div
            role="dialog"
            aria-label="Refazer tutorial"
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              left: Math.min(confirmarTutorial.x, window.innerWidth - 288 - 16),
              top: Math.min(confirmarTutorial.y + 12, window.innerHeight - 140),
            }}
            className="fixed w-72 rounded-md border border-ufsj-gray/30 bg-card p-3 text-sm text-ink shadow-lg"
          >
            <p>Deseja realizar o tutorial de preenchimento do plano de ensino?</p>
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmarTutorial(null)}
                className={classesBotao({ tamanho: "xs" })}
              >
                Não
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmarTutorial(null);
                  setPedidoTutorial((p) => p + 1);
                }}
                className={classesBotao({ tom: "confirmar", tamanho: "xs" })}
              >
                Sim
              </button>
            </div>
          </div>
        </div>
      )}

      <TutorialGuiado token={token} mostrar={mostrarTutorial} pedido={pedidoTutorial} />
    </>
  );
}
