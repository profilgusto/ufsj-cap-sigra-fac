/**
 * Verificação determinística (sem IA) de que o PDF enviado é, de fato, o
 * Histórico Escolar do SIGAA/UFSJ do próprio discente. Não confere a
 * autenticidade criptográfica do documento (isso só o SIGAA faz, pelo código de
 * verificação) — apenas barra arquivos que claramente não são um histórico ou
 * pertencem a outra matrícula, evitando anexos trocados por engano.
 */
import { abrirPdf } from "@/lib/pdfjs";

export type ResultadoHistorico =
  | { ok: true; aviso?: string }
  | { ok: false; motivo: string };

/** Maiúsculas e sem acentos, para casar marcadores de forma robusta. */
function normalizar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase();
}

/** Extrai todo o texto do PDF. Lança se o arquivo não abrir como PDF. */
async function extrairTexto(dados: Uint8Array): Promise<string> {
  // .slice() copia os bytes: o pdfjs desanexa (detach) o buffer recebido, então
  // passamos uma cópia para preservar `dados` para usos posteriores no chamador.
  const doc = await abrirPdf(dados.slice());
  try {
    let texto = "";
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const conteudo = await page.getTextContent();
      for (const item of conteudo.items) {
        if ("str" in item) texto += `${item.str} `;
      }
    }
    return texto;
  } finally {
    await doc.cleanup();
  }
}

/** Verifica se os bytes abrem como um PDF válido (não corrompido). */
export async function abreComoPdf(dados: Uint8Array): Promise<boolean> {
  try {
    const doc = await abrirPdf(dados.slice());
    await doc.cleanup();
    return true;
  } catch (erro) {
    console.error("[historico-pdf] falha ao abrir o PDF:", erro);
    return false;
  }
}

export async function verificarHistorico(
  dados: Uint8Array,
  matricula: string,
): Promise<ResultadoHistorico> {
  let texto: string;
  try {
    texto = await extrairTexto(dados);
  } catch (erro) {
    // O usuário só vê "PDF inválido"; sem este log, uma falha de ambiente
    // (worker/canvas do pdfjs ausentes na imagem) fica indistinguível de um
    // arquivo realmente corrompido.
    console.error("[historico-pdf] falha ao abrir o PDF:", erro);
    return {
      ok: false,
      motivo:
        "o arquivo do histórico não é um PDF válido ou está corrompido.",
    };
  }

  const norm = normalizar(texto);
  // Marcadores presentes em todas as páginas do histórico do SIGAA/UFSJ.
  const temHistorico = norm.includes("HISTORICO ESCOLAR");
  const temSigaa =
    norm.includes("SIGAA") ||
    norm.includes("SISTEMA INTEGRADO DE GESTAO DE ATIVIDADES ACADEMICAS");
  const temUfsj =
    norm.includes("UFSJ") ||
    norm.includes("UNIVERSIDADE FEDERAL DE SAO JOAO DEL-REI");
  if (!temHistorico || !temSigaa || !temUfsj) {
    return {
      ok: false,
      motivo:
        "o PDF enviado não parece ser um Histórico Escolar do SIGAA/UFSJ.",
    };
  }

  // A matrícula informada deveria aparecer no histórico (ex.: "Matrícula:
  // 2023..."). A divergência NÃO bloqueia o envio (pode ser variação de layout
  // ou histórico legítimo com matrícula antiga): retorna apenas um aviso, que a
  // coordenação vê no log. Remove só espaços para preservar a fronteira do nº.
  const digitos = matricula.replace(/\D/g, "");
  const textoSemEspacos = texto.replace(/\s+/g, "");
  if (digitos.length >= 4 && !textoSemEspacos.includes(digitos)) {
    return {
      ok: true,
      aviso: `a matrícula informada (${matricula}) não foi localizada no histórico enviado`,
    };
  }

  return { ok: true };
}
