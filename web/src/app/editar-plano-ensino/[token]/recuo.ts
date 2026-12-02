import { Extension } from "@tiptap/core";

/** Largura de um nível de recuo, em "ch" — equivalente a quatro espaços. */
const LARGURA = 4;
/** Trava para o professor não empurrar o texto para fora da página do PDF. */
const NIVEL_MAXIMO = 8;

/**
 * Recuo de parágrafo pelo TAB, no espírito de um editor de texto: TAB no
 * começo da linha empurra o parágrafo quatro espaços, shift+TAB traz de volta
 * e o ENTER mantém o recuo na linha seguinte.
 *
 * Dentro de listas e tabelas o TAB continua sendo dos donos originais
 * (aninhar item da lista, ir para a próxima célula) — ali a extensão sai de
 * cena. Como a prioridade é alta para vencer o ENTER do keymap padrão, todo
 * atalho daqui precisa devolver `false` explicitamente nesses casos.
 *
 * O recuo vira `padding-left` inline porque é o que sobrevive à sanitização e
 * chega igual no HTML do PDF (ver `sanitizarHtmlEditor` e `plano-html`).
 */
export const Recuo = Extension.create({
  name: "recuo",
  priority: 1000,

  addGlobalAttributes() {
    return [
      {
        types: ["paragraph"],
        attributes: {
          recuo: {
            default: 0,
            parseHTML: (element) => {
              const nivel = Number.parseFloat(element.style.paddingLeft) / LARGURA;
              if (!Number.isFinite(nivel) || nivel <= 0) return 0;
              return Math.min(Math.round(nivel), NIVEL_MAXIMO);
            },
            renderHTML: (attrs) =>
              attrs.recuo
                ? { style: `padding-left: ${attrs.recuo * LARGURA}ch` }
                : {},
          },
        },
      },
    ];
  },

  addKeyboardShortcuts() {
    const soParagrafo = () =>
      this.editor.isActive("paragraph") &&
      !this.editor.isActive("listItem") &&
      !this.editor.isActive("table");

    const recuar = (passo: number) => () => {
      if (!soParagrafo()) return false;
      const atual: number = this.editor.getAttributes("paragraph").recuo ?? 0;
      const novo = Math.min(Math.max(atual + passo, 0), NIVEL_MAXIMO);
      // No limite não há o que mudar, mas ainda assim consumimos a tecla: um
      // TAB que escapa tira o foco do editor e vai para o próximo controle.
      if (novo === atual) return true;
      return this.editor
        .chain()
        .focus()
        .updateAttributes("paragraph", { recuo: novo })
        .run();
    };

    return {
      Tab: recuar(1),
      "Shift-Tab": recuar(-1),
      Enter: () => {
        if (!soParagrafo()) return false;
        const recuo: number = this.editor.getAttributes("paragraph").recuo ?? 0;
        if (!recuo) return false;
        return this.editor
          .chain()
          .splitBlock()
          .updateAttributes("paragraph", { recuo })
          .run();
      },
    };
  },
});
