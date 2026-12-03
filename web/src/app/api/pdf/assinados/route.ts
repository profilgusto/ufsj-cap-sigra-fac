import { NextResponse, type NextRequest } from "next/server";
import { ehUuid } from "@/lib/uuid";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { and, desc, eq, inArray } from "drizzle-orm";
import JSZip from "jszip";
import { db, tables } from "@/db";
import { getUsuarioSessao, podeLerFerramentaDoCurso } from "@/lib/auth";
import { cursoPorSigla } from "@/lib/cursos";
import { nomeArquivoPlano } from "@/lib/gerar-pdf";
import type { DadosPlano } from "@/lib/plano-html";
import { s3, S3_BUCKET } from "@/lib/s3";
import { semestreDoCurso } from "@/lib/semestre";

/**
 * ZIP com os PDFs JÁ ASSINADOS arquivados no FAC para o semestre do
 * curso (`?curso=<sigla>&semestreId=<id>`; `&ofertas=<id>,<id>` restringe às
 * ofertas dadas). Espelha a rota do lote de PDFs gerados, mas lê a
 * tabela `plano_assinado` (uma linha por oferta).
 */
export async function GET(request: NextRequest) {
  // O proxy já barra sem sessão; checagem repetida perto do dado (defesa em profundidade).
  const usuario = await getUsuarioSessao();
  if (!usuario) {
    return NextResponse.json({ error: "não autenticado" }, { status: 401 });
  }

  const sigla = request.nextUrl.searchParams.get("curso");
  const curso = sigla ? await cursoPorSigla(sigla) : null;
  if (!curso) {
    return NextResponse.json(
      { error: "informe o curso (?curso=<sigla>)" },
      { status: 400 },
    );
  }
  if (!podeLerFerramentaDoCurso(usuario, curso.id)) {
    return NextResponse.json({ error: "acesso negado" }, { status: 403 });
  }

  const semestreId = request.nextUrl.searchParams.get("semestreId");
  const ativo = semestreId ? await semestreDoCurso(curso.id, semestreId) : null;
  if (!ativo) {
    return NextResponse.json(
      { error: "informe um semestre do curso (?semestreId=<id>)" },
      { status: 400 },
    );
  }

  const idsParam = request.nextUrl.searchParams.get("ofertas");
  const filtro = idsParam
    ? new Set(idsParam.split(",").map((s) => s.trim()).filter(ehUuid))
    : null;

  const assinados = await db
    .select({ assinado: tables.planoAssinado })
    .from(tables.planoAssinado)
    .innerJoin(
      tables.oferta,
      eq(tables.planoAssinado.ofertaId, tables.oferta.id),
    )
    .where(
      and(
        eq(tables.oferta.semestreId, ativo.id),
        // `?ofertas=id1,id2,…` restringe às ofertas escolhidas.
        ...(filtro ? [inArray(tables.oferta.id, [...filtro])] : []),
      ),
    );

  if (assinados.length === 0) {
    return NextResponse.json(
      { error: "nenhum plano assinado arquivado neste semestre" },
      { status: 404 },
    );
  }

  // Nome dentro do ZIP: o mesmo do PDF oficial (disciplina + docente), com o
  // sufixo "-assinado", para que os dois lotes casem na conferência. O nome
  // original do arquivo enviado só entra se a oferta não tiver PDF gerado.
  const gerados = await db
    .select({ plano: tables.planoPdf })
    .from(tables.planoPdf)
    .innerJoin(tables.oferta, eq(tables.planoPdf.ofertaId, tables.oferta.id))
    .where(eq(tables.oferta.semestreId, ativo.id))
    .orderBy(desc(tables.planoPdf.geradoEm));
  const snapshots = new Map<string, DadosPlano>();
  for (const g of gerados) {
    if (!snapshots.has(g.plano.ofertaId)) {
      snapshots.set(g.plano.ofertaId, g.plano.snapshot as DadosPlano);
    }
  }

  const zip = new JSZip();
  // Duas ofertas da mesma disciplina com o mesmo docente dariam o mesmo nome;
  // o sufixo numérico evita que uma sobrescreva a outra dentro do ZIP.
  const usados = new Map<string, number>();
  for (const { assinado } of assinados) {
    const obj = await s3.send(
      new GetObjectCommand({ Bucket: S3_BUCKET, Key: assinado.minioKey }),
    );
    const snapshot = snapshots.get(assinado.ofertaId);
    const nome = snapshot
      ? nomeArquivoPlano(snapshot).replace(/\.pdf$/, " - assinado.pdf")
      : assinado.nomeOriginal;
    const repetido = usados.get(nome) ?? 0;
    usados.set(nome, repetido + 1);
    zip.file(
      repetido ? nome.replace(/\.pdf$/, `-${repetido + 1}.pdf`) : nome,
      await obj.Body!.transformToByteArray(),
    );
  }

  const bytes = await zip.generateAsync({ type: "uint8array" });
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "content-type": "application/zip",
      "content-disposition": `attachment; filename="planos-assinados-${curso.sigla}-${ativo.ano}-${ativo.numero}.zip"`,
    },
  });
}
