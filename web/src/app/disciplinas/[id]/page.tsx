import { ehUuid } from "@/lib/uuid";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RodapeFacSessao } from "@/components/rodape-fac";
import { Topbar } from "@/components/topbar";
import { eq, or } from "drizzle-orm";
import { db, tables } from "@/db";
import { candidatasDe, type Candidata } from "@/app/disciplinas/requisitos";
import { DisciplinaDetalhe } from "@/app/disciplinas/disciplina-detalhe";
import { classesBotao } from "@/components/botao";
import { getUsuarioSessao, podeEditarCurso } from "@/lib/auth";
import {
  BarraEdicaoDetalhe,
  DisciplinasAcoes,
} from "@/app/disciplinas/disciplinas-acoes";


export const metadata = { title: "Disciplina" };

export const dynamic = "force-dynamic";

export default async function DisciplinaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ voltar?: string }>;
}) {
  const { id } = await params;
  if (!ehUuid(id)) notFound();
  const { voltar } = await searchParams;

  // Volta para a visualização de origem (lista/mapa) — só aceita caminho interno.
  const voltarHref =
    voltar && voltar.startsWith("/disciplinas") ? voltar : "/disciplinas";

  const [d] = await db
    .select()
    .from(tables.disciplina)
    .where(eq(tables.disciplina.id, id));
  if (!d) notFound();

  const [ppc] = await db
    .select({ cursoId: tables.ppc.cursoId })
    .from(tables.ppc)
    .where(eq(tables.ppc.id, d.ppcId));
  const usuario = await getUsuarioSessao();
  const podeEditar =
    usuario !== null && !!ppc && podeEditarCurso(usuario, ppc.cursoId);

  // Demais disciplinas do mesmo PPC: candidatas a serem citadas nos requisitos.
  const irmas = await db
    .select({
      id: tables.disciplina.id,
      componenteCurricular: tables.disciplina.componenteCurricular,
    })
    .from(tables.disciplina)
    .where(eq(tables.disciplina.ppcId, d.ppcId));
  const candidatas: Candidata[] = candidatasDe(irmas, d.id);

  // Equivalentes do outro currículo (Tabela 2 do PPC). A relação é simétrica:
  // a disciplina pode aparecer em qualquer das duas colunas do par.
  const paresEquiv = await db
    .select()
    .from(tables.disciplinaEquivalencia)
    .where(
      or(
        eq(tables.disciplinaEquivalencia.disciplinaAId, d.id),
        eq(tables.disciplinaEquivalencia.disciplinaBId, d.id),
      ),
    );
  const idsEquiv = paresEquiv.map((p) =>
    p.disciplinaAId === d.id ? p.disciplinaBId : p.disciplinaAId,
  );
  const equivalentes = idsEquiv.length
    ? await db
        .select({
          id: tables.disciplina.id,
          nome: tables.disciplina.componenteCurricular,
        })
        .from(tables.disciplina)
        .where(or(...idsEquiv.map((id) => eq(tables.disciplina.id, id))))
    : [];

  return (
    <>
      <main className="flex-1">
        <Topbar
          titulo={`FAC - ${d.componenteCurricular}`}
          subtitulo={
            <Link href={voltarHref} className="hover:underline">
              ← Disciplinas
            </Link>
          }
          acoes={<DisciplinasAcoes podeEditar={podeEditar} />}
        />
        <BarraEdicaoDetalhe
          editarHref={`/disciplinas/${d.id}/editar`}
          podeEditar={podeEditar}
        />

        <div className="mx-auto max-w-4xl space-y-8 px-6 py-8">
          {!d.revisado && (
            <div className="flex items-center justify-between rounded-lg border border-ufsj-gray/30 bg-card px-4 py-3 shadow-sm">
              <p className="text-sm">
                Conferência da extração do PPC:{" "}
                <span className="font-medium text-amber-700">pendente</span>
              </p>
              <Link
                href={`/disciplinas/${d.id}/conferir`}
                className={classesBotao({ tamanho: "sm" })}
              >
                Revisar e conferir
              </Link>
            </div>
          )}

          <DisciplinaDetalhe
            dados={{
              id: d.id,
              componenteCurricular: d.componenteCurricular,
              curriculo: d.curriculo,
              periodo: d.periodo,
              natureza: d.natureza,
              unidadeAcademica: d.unidadeAcademica,
              grau: d.grau,
              codigoSigaa: d.codigoSigaa,
              chTeorica: d.chTeorica,
              chPratica: d.chPratica,
              chTotal: d.chTotal,
              preRequisito: d.preRequisito,
              correquisito: d.correquisito,
              ementa: d.ementa,
              objetivos: d.objetivos,
              bibliografiaBasica: d.bibliografiaBasica,
              bibliografiaComplementar: d.bibliografiaComplementar,
              candidatas,
              equivalentes,
            }}
            voltarHref={voltarHref}
          />
        </div>
      </main>
      <RodapeFacSessao />
    </>
  );
}
