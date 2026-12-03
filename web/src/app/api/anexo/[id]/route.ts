import { ehUuid } from "@/lib/uuid";
import { NextResponse } from "next/server";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { eq } from "drizzle-orm";
import { db, tables } from "@/db";
import { getUsuarioSessao, podeEditarCurso } from "@/lib/auth";
import { cursoDaSolicitacao } from "@/lib/cursos";
import { disposicaoPdf } from "@/lib/gerar-pdf";
import { s3, S3_BUCKET } from "@/lib/s3";

/**
 * Serve um anexo de solicitação (arquivo no Garage (S3)). Por padrão força download
 * (`attachment`); `?inline=1` serve inline para a pré-visualização em popup.
 *
 * O anexo é documento pessoal do discente (histórico escolar), então a rota
 * repete a MESMA regra da leitura da solicitação em
 * `app/inscricoes-periodicas/actions.ts` (`exigirEdicaoCurso`): sessão só não
 * basta — o colegiado e a coordenação de outro curso ficam de fora.
 * Sem isso, quem obtivesse o id do anexo baixaria o documento por fora da tela
 * que já o protege.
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
  const inline = new URL(req.url).searchParams.get("inline") === "1";

  const [anexo] = await db
    .select()
    .from(tables.solicitacaoAnexo)
    .where(eq(tables.solicitacaoAnexo.id, id));
  if (!anexo) {
    return NextResponse.json({ error: "não encontrado" }, { status: 404 });
  }

  if (!podeEditarCurso(usuario, await cursoDaSolicitacao(anexo.solicitacaoId))) {
    return NextResponse.json({ error: "acesso negado" }, { status: 403 });
  }

  const obj = await s3.send(
    new GetObjectCommand({ Bucket: S3_BUCKET, Key: anexo.minioKey }),
  );
  const bytes = await obj.Body!.transformToByteArray();

  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "content-type": anexo.contentType,
      "content-disposition": disposicaoPdf(anexo.nomeOriginal, inline),
      "x-content-type-options": "nosniff",
    },
  });
}
