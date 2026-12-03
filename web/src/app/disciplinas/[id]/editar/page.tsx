import { ehUuid } from "@/lib/uuid";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RodapeFacSessao } from "@/components/rodape-fac";
import { Topbar } from "@/components/topbar";
import { asc, eq, inArray, or } from "drizzle-orm";
import { db, tables } from "@/db";
import { DisciplinaForm } from "../../nova/disciplina-form";
import { atualizarDisciplina } from "../../actions";
import { montarDefaults } from "@/lib/disciplina-defaults";


export const metadata = { title: "Editar disciplina" };

export const dynamic = "force-dynamic";

export default async function EditarDisciplinaPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!ehUuid(id)) notFound();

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
  const [unidadesDisc, unidadesProf] = await Promise.all([
    db
      .selectDistinct({ v: tables.disciplina.unidadeAcademica })
      .from(tables.disciplina),
    db
      .selectDistinct({ v: tables.professor.departamento })
      .from(tables.professor),
  ]);

  const unidades = [
    ...new Set([...unidadesDisc, ...unidadesProf].map((r) => r.v)),
  ]
    .filter((v) => v && v !== "–")
    .sort((a, b) => a.localeCompare(b, "pt-BR"));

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

  // Os requisitos salvos são nomes de disciplinas do mesmo PPC.
  const defaults = montarDefaults(
    d,
    equivalenciaOpcoes.filter((o) => o.ppcId === d.ppcId).map((o) => o.nome),
    equivalentes,
  );

  return (
    <>
      <main className="flex-1">
        <Topbar
          titulo="FAC - Editar disciplina"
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
