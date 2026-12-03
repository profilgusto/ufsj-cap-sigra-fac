import { NextResponse } from "next/server";
import { ehUuid } from "@/lib/uuid";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import {
  getUsuarioSessao,
  podeEditarCurso,
  podeLerFerramentaDoCurso,
} from "@/lib/auth";
import { cursoDaOferta } from "@/lib/cursos";
import {
  disposicaoPdf,
  garantirPdfOferta,
  nomeArquivoPlano,
} from "@/lib/gerar-pdf";
import { registrarEvento } from "@/lib/log";
import { rotuloOferta } from "@/lib/oferta";
import { s3, S3_BUCKET } from "@/lib/s3";

/**
 * Baixa o PDF vigente do plano de uma oferta, gerando-o sob demanda: se ainda
 * não houver PDF, ou se o conteúdo mudou desde o último, um novo é produzido
 * antes do download. O proxy já barra sem sessão; checamos de novo por defesa
 * em profundidade.
 *
 * O download é restrito a quem usa a ferramenta (coordenação, SIGRA e admin)
 * e, para a coordenação, ao próprio curso; o colegiado nunca acessa PDFs.
 * GERAR, porém, é escrita — grava no
 * Garage (S3), insere em `plano_pdf` e registra na auditoria em nome de quem
 * pediu — e por isso fica limitado a quem pode editar o curso.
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

  // O colegiado NÃO acessa PDFs (nem lê, nem gera): revisa pelo conteúdo no
  // modal de revisão.
  if (!podeLerFerramentaDoCurso(usuario, cursoId)) {
    return NextResponse.json({ error: "acesso negado" }, { status: 403 });
  }

  const plano = await garantirPdfOferta(id, {
    permitirGerar: podeEditarCurso(usuario, cursoId),
  });
  if (!plano) {
    return NextResponse.json({ error: "não encontrado" }, { status: 404 });
  }

  if (plano.gerado) {
    await registrarEvento({
      acao: "oferta.pdf_gerado",
      entidade: "oferta",
      entidadeId: id,
      cursoId,
      ator: usuario.nome,
      descricao: `PDF gerado da oferta ${await rotuloOferta(id)}`,
    });
  }

  const obj = await s3.send(
    new GetObjectCommand({ Bucket: S3_BUCKET, Key: plano.minioKey }),
  );
  const bytes = await obj.Body!.transformToByteArray();
  const inline = new URL(req.url).searchParams.get("inline") === "1";

  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": disposicaoPdf(nomeArquivoPlano(plano.dados), inline),
    },
  });
}
