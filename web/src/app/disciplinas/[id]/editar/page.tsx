import Link from "next/link";
import { notFound } from "next/navigation";
import { RodapeFacSessao } from "@/components/rodape-fac";
import { Topbar } from "@/components/topbar";
import { asc, eq, inArray, or } from "drizzle-orm";
import { db, tables } from "@/db";
import { DisciplinaForm } from "../../nova/disciplina-form";
import { atualizarDisciplina } from "../../actions";
import { montarDefaults } from "@/lib/disciplina-defaults";

export const dynamic = "force-dynamic";

export default async function EditarDisciplinaPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [d] = await db
    .select()
    .from(tables.disciplina)
    .where(eq(tables.disciplina.id, id));
  if (!d) notFound();

  // PPCs do curso desta disciplina (mover de currículo é permitido; de curso, não).
  const [ppcDaDisciplina] = await db
    .select({ cursoId: tables.ppc.cursoId })
    .from(tables.ppc)
    .where(eq(tables.ppc.id, d.ppcId));
  const ppcs = await db
    .select()
    .from(tables.ppc)
    .where(eq(tables.ppc.cursoId, ppcDaDisciplina.cursoId))
    .orderBy(asc(tables.ppc.ano));
  const ppcIds = ppcs.map((p) => p.id);

  // Sugestões dos autocompletes — mesma origem da tela de cadastro.
  const [unidadesDisc, unidadesProf, nomesRows] = await Promise.all([
    db
      .selectDistinct({ v: tables.disciplina.unidadeAcademica })
      .from(tables.disciplina),
    db
      .selectDistinct({ v: tables.professor.departamento })
      .from(tables.professor),
    db
      .selectDistinct({ v: tables.disciplina.componenteCurricular })
      .from(tables.disciplina)
      .orderBy(asc(tables.disciplina.componenteCurricular)),
  ]);

  const unidades = [
    ...new Set([...unidadesDisc, ...unidadesProf].map((r) => r.v)),
  ]
    .filter((v) => v && v !== "–")
    .sort((a, b) => a.localeCompare(b, "pt-BR"));
  const disciplinasNomes = nomesRows.map((r) => r.v);

  // Disciplinas do curso (todos os PPCs dele) como candidatas a equivalente, e
  // os ids já equivalentes a esta (linhas onde ela aparece em qualquer coluna).
  const [equivalenciaOpcoes, paresAtuais] = await Promise.all([
    db
      .select({
        id: tables.disciplina.id,
        nome: tables.disciplina.componenteCurricular,
        ppcId: tables.disciplina.ppcId,
      })
      .from(tables.disciplina)
      .where(inArray(tables.disciplina.ppcId, ppcIds))
      .orderBy(asc(tables.disciplina.componenteCurricular)),
    db
      .select()
      .from(tables.disciplinaEquivalencia)
      .where(
        or(
          eq(tables.disciplinaEquivalencia.disciplinaAId, id),
          eq(tables.disciplinaEquivalencia.disciplinaBId, id),
        ),
      ),
  ]);
  const equivalentes = paresAtuais.map((p) =>
    p.disciplinaAId === id ? p.disciplinaBId : p.disciplinaAId,
  );

  const defaults = montarDefaults(d, disciplinasNomes, equivalentes);

  return (
    <>
      <main className="flex-1">
        <Topbar
          titulo="FAC · Editar disciplina"
          subtitulo={
            <Link href={`/disciplinas/${id}`} className="hover:underline">
              ← {d.componenteCurricular}
            </Link>
          }
        />

        <div className="mx-auto max-w-4xl px-6 py-8">
          <DisciplinaForm
            ppcs={ppcs}
            ppcSelecionado={undefined}
            unidades={unidades}
            disciplinasNomes={disciplinasNomes}
            equivalenciaOpcoes={equivalenciaOpcoes}
            onSubmit={atualizarDisciplina.bind(null, id, `/disciplinas/${id}`)}
            defaults={defaults}
            submitLabel="Salvar alterações"
            savingLabel="Salvando…"
          />
        </div>
      </main>
      <RodapeFacSessao />
    </>
  );
}
