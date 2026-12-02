import { NextResponse } from "next/server";
import { verificarTokenEdicao } from "@/lib/token";
import {
  coletarDadosPlano,
  disposicaoPdf,
  historicoPlano,
  nomeArquivoPlano,
  renderizarPdf,
} from "@/lib/gerar-pdf";

/**
 * Preview do PDF para o professor (sem gravar nada). Mostra o plano como ele
 * será gerado, com os dados salvos até o momento. Com `?download=1` sai como
 * anexo, no mesmo padrão de nome dos PDFs de plano já publicados.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const baixar = new URL(req.url).searchParams.has("download");

  const auth = await verificarTokenEdicao(token);
  if (!auth) {
    return NextResponse.json({ error: "link inválido" }, { status: 403 });
  }

  const dados = await coletarDadosPlano(auth.ofertaId);
  if (!dados) {
    return NextResponse.json({ error: "oferta não encontrada" }, { status: 404 });
  }

  // A prévia do docente é sempre um rascunho: exibe a tarja "preliminar".
  const pdf = await renderizarPdf(dados.dados, {
    preliminar: true,
    historico: await historicoPlano(auth.ofertaId),
  });
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": disposicaoPdf(
        nomeArquivoPlano(dados.dados),
        !baixar,
      ),
    },
  });
}
