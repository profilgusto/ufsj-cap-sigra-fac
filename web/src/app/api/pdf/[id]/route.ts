import { ehUuid } from "@/lib/uuid";
import { NextResponse } from "next/server";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { eq } from "drizzle-orm";
import { db, tables } from "@/db";
import { getUsuarioSessao, podeLerFerramentaDoCurso } from "@/lib/auth";
import { cursoDaOferta } from "@/lib/cursos";
import { disposicaoPdf, nomeArquivoPlano } from "@/lib/gerar-pdf";
import type { DadosPlano } from "@/lib/plano-html";
import { s3, S3_BUCKET } from "@/lib/s3";

/** Baixa o PDF gerado (arquivo no Garage (S3) referenciado por plano_pdf). */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  // O proxy já barra sem sessão; checagem repetida perto do dado (defesa em profundidade).
  const usuario = await getUsuarioSessao();
  if (!usuario) {
    return NextResponse.json({ error: "não autenticado" }, { status: 401 });
  }

  const { id } = await params;
  if (!ehUuid(id)) {
    return NextResponse.json({ error: "não encontrado" }, { status: 404 });
  }

  const [plano] = await db
    .select()
    .from(tables.planoPdf)
    .where(eq(tables.planoPdf.id, id));
  if (!plano) {
    return NextResponse.json({ error: "não encontrado" }, { status: 404 });
  }
  const cursoId = await cursoDaOferta(plano.ofertaId).catch(() => null);
  if (!cursoId || !podeLerFerramentaDoCurso(usuario, cursoId)) {
    return NextResponse.json({ error: "acesso negado" }, { status: 403 });
  }
  // Retenção de 1 ano: o arquivo já saiu do Garage; o PDF pode ser gerado de
  // novo pelo download da oferta (/api/pdf/oferta/<id>).
  if (plano.arquivoRemovidoEm) {
    return NextResponse.json(
      {
        error:
          "arquivo expirado (retenção de 1 ano); gere o PDF novamente pela oferta",
      },
      { status: 410 },
    );
  }

  const obj = await s3.send(
    new GetObjectCommand({ Bucket: S3_BUCKET, Key: plano.minioKey }),
  );
  const bytes = await obj.Body!.transformToByteArray();
  // O nome vem do snapshot congelado no PDF, não da chave do Garage (S3).
  const nome = nomeArquivoPlano(plano.snapshot as DadosPlano);

  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": disposicaoPdf(nome),
    },
  });
}
