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
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

/** Teto de área de imagem decodificada, como guarda de memória (~16 Mpx). */
const MAX_IMAGE_SIZE = 16 * 1024 * 1024;

/** Abre um PDF não confiável. Lança se os bytes não forem um PDF válido. */
export function abrirPdf(dados: Uint8Array) {
  return getDocument({
    data: dados,
    // Não converter fontes embutidas em @font-face nem recorrer às fontes do
    // sistema: só interessa o texto, e ambos ampliam a superfície de parsing.
    disableFontFace: true,
    useSystemFonts: false,
    maxImageSize: MAX_IMAGE_SIZE,
  }).promise;
}
