import { NextResponse } from "next/server";
import { ehUuid } from "@/lib/uuid";
import { getUsuarioSessao, podeLerFerramentaDoCurso } from "@/lib/auth";
import { cursoDaOferta } from "@/lib/cursos";
import {
  disposicaoPdf,
  gerarPdfAoVivo,
  nomeArquivoPlano,
} from "@/lib/gerar-pdf";

/**
 * PDF do plano de uma oferta, renderizado NA HORA a cada pedido: o FAC não
 * armazena PDFs preliminares nem validados (só os assinados enviados pelos
 * usuários). Sem escrita em Garage/banco, então basta poder ler o curso. O
 * proxy já barra sem sessão; checamos de novo por defesa em profundidade.
 *
 * O download é restrito a quem usa a ferramenta (coordenação, SIGRA e admin)
 * e, para a coordenação, ao próprio curso; o colegiado nunca acessa PDFs.
 *
 * Por padrão baixa como anexo; `?inline=1` serve inline, para a
 * pré-visualização em popup na revisão do plano.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const usuario = await getUsuarioSessao();
  if (!usuario) {
    return NextResponse.json({ error: "não autenticado" }, { status: 401 });
  }

  const { id } = await params;
  if (!ehUuid(id)) {
    return NextResponse.json({ error: "não encontrado" }, { status: 404 });
  }
  // `cursoDaOferta` lança quando a oferta não existe; aqui isso é só um 404.
  const cursoId = await cursoDaOferta(id).catch(() => null);
  if (!cursoId) {
    return NextResponse.json({ error: "não encontrado" }, { status: 404 });
  }

  // O colegiado NÃO acessa PDFs: revisa pelo conteúdo no modal de revisão.
  if (!podeLerFerramentaDoCurso(usuario, cursoId)) {
    return NextResponse.json({ error: "acesso negado" }, { status: 403 });
  }

  const gerado = await gerarPdfAoVivo(id);
  if (!gerado) {
    return NextResponse.json({ error: "não encontrado" }, { status: 404 });
  }

  const inline = new URL(req.url).searchParams.get("inline") === "1";
  return new NextResponse(new Uint8Array(gerado.pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": disposicaoPdf(nomeArquivoPlano(gerado.dados), inline),
      "cache-control": "private, no-store",
    },
  });
}
