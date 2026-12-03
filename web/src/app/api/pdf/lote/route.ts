import { NextResponse, type NextRequest } from "next/server";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { and, desc, eq, isNull } from "drizzle-orm";
import JSZip from "jszip";
import { db, tables } from "@/db";
import { getUsuarioSessao, podeLerFerramentaDoCurso } from "@/lib/auth";
import { cursoPorSigla } from "@/lib/cursos";
import { nomeArquivoPlano } from "@/lib/gerar-pdf";
import type { DadosPlano } from "@/lib/plano-html";
import { s3, S3_BUCKET } from "@/lib/s3";
import { semestreDoCurso } from "@/lib/semestre";

/**
 * ZIP com o PDF mais recente de cada oferta do semestre do curso
 * (`?curso=<sigla>&semestreId=<id>`). Com `?ofertas=<id>,<id>,…` restringe às ofertas dadas.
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

  const planos = await db
    .select({ plano: tables.planoPdf })
    .from(tables.planoPdf)
    .innerJoin(tables.oferta, eq(tables.planoPdf.ofertaId, tables.oferta.id))
    .where(
      and(
        eq(tables.oferta.semestreId, ativo.id),
        // Arquivos expirados (retenção de 1 ano) já não existem no Garage.
        isNull(tables.planoPdf.arquivoRemovidoEm),
      ),
    )
    .orderBy(desc(tables.planoPdf.geradoEm));

  // Restringe às ofertas pedidas, quando informadas (`?ofertas=id1,id2,…`).
  const idsParam = request.nextUrl.searchParams.get("ofertas");
  const filtro = idsParam
    ? new Set(idsParam.split(",").map((s) => s.trim()).filter(Boolean))
    : null;

  // apenas o mais recente por oferta
  const vistos = new Set<string>();
  const recentes = planos
    .map((p) => p.plano)
    .filter((p) => {
      if (filtro && !filtro.has(p.ofertaId)) return false;
      if (vistos.has(p.ofertaId)) return false;
      vistos.add(p.ofertaId);
      return true;
    });

  if (recentes.length === 0) {
    return NextResponse.json(
      { error: "nenhum PDF gerado neste semestre" },
      { status: 404 },
    );
  }

  const zip = new JSZip();
  // Duas ofertas da mesma disciplina com o mesmo docente dariam o mesmo nome;
  // o sufixo numérico evita que uma sobrescreva a outra dentro do ZIP.
  const usados = new Map<string, number>();
  for (const p of recentes) {
    const obj = await s3.send(
      new GetObjectCommand({ Bucket: S3_BUCKET, Key: p.minioKey }),
    );
    const nome = nomeArquivoPlano(p.snapshot as DadosPlano);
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
      "content-disposition": `attachment; filename="planos-${curso.sigla}-${ativo.ano}-${ativo.numero}.zip"`,
    },
  });
}
