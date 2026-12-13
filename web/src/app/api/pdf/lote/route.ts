import { NextResponse, type NextRequest } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import JSZip from "jszip";
import { db, tables } from "@/db";
import { getUsuarioSessao, podeLerFerramentaDoCurso } from "@/lib/auth";
import { cursoPorSigla } from "@/lib/cursos";
import { gerarPdfAoVivo, nomeArquivoPlano } from "@/lib/gerar-pdf";
import { ehUuid } from "@/lib/uuid";
import { semestreDoCurso } from "@/lib/semestre";

/**
 * ZIP com o PDF (gerado na hora) de cada plano validado do semestre do curso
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

  // Restringe às ofertas pedidas, quando informadas (`?ofertas=id1,id2,…`);
  // sem o parâmetro, vale todo plano já validado do semestre.
  const idsParam = request.nextUrl.searchParams.get("ofertas");
  const filtro = idsParam
    ? [...new Set(idsParam.split(",").map((s) => s.trim()).filter(ehUuid))]
    : null;

  const ofertas = await db
    .select({ id: tables.oferta.id })
    .from(tables.oferta)
    .where(
      and(
        eq(tables.oferta.semestreId, ativo.id),
        filtro
          ? inArray(tables.oferta.id, filtro)
          : inArray(tables.oferta.status, ["finalizado", "coletado_assinatura"]),
      ),
    );

  if (ofertas.length === 0) {
    return NextResponse.json(
      { error: "nenhum plano para gerar neste semestre" },
      { status: 404 },
    );
  }

  // PDFs não são armazenados: cada um é renderizado agora, um por vez para não
  // sobrecarregar o pdf-worker.
  const zip = new JSZip();
  // Duas ofertas da mesma disciplina com o mesmo docente dariam o mesmo nome;
  // o sufixo numérico evita que uma sobrescreva a outra dentro do ZIP.
  const usados = new Map<string, number>();
  for (const { id } of ofertas) {
    const gerado = await gerarPdfAoVivo(id);
    if (!gerado) continue;
    const nome = nomeArquivoPlano(gerado.dados);
    const repetido = usados.get(nome) ?? 0;
    usados.set(nome, repetido + 1);
    zip.file(
      repetido ? nome.replace(/\.pdf$/, `-${repetido + 1}.pdf`) : nome,
      gerado.pdf,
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
