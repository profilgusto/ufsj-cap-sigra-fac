import { NextResponse } from "next/server";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { eq } from "drizzle-orm";
import { db, tables } from "@/db";
import { getUsuarioSessao } from "@/lib/auth";
import { disposicaoPdf } from "@/lib/gerar-pdf";
import { s3, S3_BUCKET } from "@/lib/s3";

/**
 * Serve o PDF assinado arquivado de uma oferta (`id` = id da oferta, como na
 * rota do PDF gerado). Por padrão baixa como anexo; `?inline=1` serve inline,
 * para a pré-visualização em popup. O proxy já barra sem sessão; checamos de
 * novo por defesa em profundidade.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await getUsuarioSessao())) {
    return NextResponse.json({ error: "não autenticado" }, { status: 401 });
  }

  const { id } = await params;
  const [assinado] = await db
    .select()
    .from(tables.planoAssinado)
    .where(eq(tables.planoAssinado.ofertaId, id));
  if (!assinado) {
    return NextResponse.json({ error: "não encontrado" }, { status: 404 });
  }

  const obj = await s3.send(
    new GetObjectCommand({ Bucket: S3_BUCKET, Key: assinado.minioKey }),
  );
  const bytes = await obj.Body!.transformToByteArray();
  const inline = new URL(req.url).searchParams.get("inline") === "1";

  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": disposicaoPdf(assinado.nomeOriginal, inline),
      "x-content-type-options": "nosniff",
    },
  });
}
