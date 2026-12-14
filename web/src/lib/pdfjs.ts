/**
 * Ponto único de abertura de PDF com o pdfjs. Todo PDF que a app abre é
 * ARQUIVO ENVIADO POR TERCEIRO — o histórico anexado no formulário público do
 * discente (antes de qualquer login) e a lista de alunos importada do SIGAA —
 * então as opções de endurecimento valem para todos os casos e ficam aqui,
 * em vez de repetidas (e fatalmente esquecidas) em cada `getDocument`.
 *
 * Contra a GHSA-hq66-cqwq-w95j (execução arbitrária de JS ao abrir um PDF
 * malicioso) quem protege é a VERSÃO do pacote: a opção `isEvalSupported`, que
 * desligava esse caminho, deixou de existir no pdfjs 6.x — o próprio uso de
 * `eval` foi removido da biblioteca. Manter `pdfjs-dist` atualizado é, aqui,
 * um requisito de segurança e não só de manutenção.
 *
 * As opções abaixo reduzem o que é tocado ao processar arquivo não confiável.
 * A app só extrai TEXTO (`getTextContent`), nunca rasteriza página, então nada
 * ligado a renderização precisa estar ligado.
 */

/**
 * A imagem de produção NÃO traz o `@napi-rs/canvas` (binário nativo do Skia que
 * o pdfjs carrega sozinho): ele exige AVX e derruba o Node com SIGILL em CPUs
 * sem essa instrução, como a Xeon X5660 do servidor. Sem ele o pdfjs 6 não
 * encontra `DOMMatrix`/`Path2D` nem para ser importado, então damos stubs —
 * só extraímos TEXTO, nada aqui rasteriza página. Onde o canvas existe (dev),
 * os globais já vêm definidos e nada é sobrescrito.
 */
function garantirGlobaisDeRenderizacao() {
  const g = globalThis as Record<string, unknown>;
  if (typeof g.DOMMatrix === "undefined") {
    g.DOMMatrix = class DOMMatrix {
      a = 1; b = 0; c = 0; d = 1; e = 0; f = 0;
      constructor(init?: number[]) {
        if (Array.isArray(init) && init.length >= 6)
          [this.a, this.b, this.c, this.d, this.e, this.f] = init;
      }
      multiplySelf() { return this; }
      preMultiplySelf() { return this; }
      translateSelf() { return this; }
      scaleSelf() { return this; }
      invertSelf() { return this; }
    };
  }
  if (typeof g.Path2D === "undefined") g.Path2D = class Path2D {};
}

let pdfjs: Promise<typeof import("pdfjs-dist/legacy/build/pdf.mjs")> | null = null;
function carregarPdfjs() {
  // Import dinâmico: os stubs precisam existir ANTES da avaliação do módulo.
  garantirGlobaisDeRenderizacao();
  return (pdfjs ??= import("pdfjs-dist/legacy/build/pdf.mjs"));
}

/** Teto de área de imagem decodificada, como guarda de memória (~16 Mpx). */
const MAX_IMAGE_SIZE = 16 * 1024 * 1024;

/** Abre um PDF não confiável. Lança se os bytes não forem um PDF válido. */
export async function abrirPdf(dados: Uint8Array) {
  const { getDocument } = await carregarPdfjs();
  return getDocument({
    data: dados,
    // Não converter fontes embutidas em @font-face nem recorrer às fontes do
    // sistema: só interessa o texto, e ambos ampliam a superfície de parsing.
    disableFontFace: true,
    useSystemFonts: false,
    maxImageSize: MAX_IMAGE_SIZE,
  }).promise;
}
