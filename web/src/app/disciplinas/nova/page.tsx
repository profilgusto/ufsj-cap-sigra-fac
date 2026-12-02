import Link from "next/link";
import { asc, eq, inArray } from "drizzle-orm";
import { RodapeFacSessao } from "@/components/rodape-fac";
import { Topbar } from "@/components/topbar";
import { db, tables } from "@/db";
import { redirect } from "next/navigation";
import { getUsuarioSessao, podeEditarCurso } from "@/lib/auth";
import { resolverCursoAtivo } from "@/lib/cursos";
import { DisciplinaForm } from "./disciplina-form";

export const dynamic = "force-dynamic";

export default async function NovaDisciplinaPage({
  searchParams,
}: {
  searchParams: Promise<{ curso?: string; ppc?: string }>;
}) {
  const { curso: cursoParam, ppc: ppcParam } = await searchParams;
  const usuario = await getUsuarioSessao();
  if (!usuario) redirect("/login");
  const cursoAtivo = await resolverCursoAtivo(cursoParam, usuario);
  // Colegiado é somente leitura.
  if (!podeEditarCurso(usuario, cursoAtivo.id)) redirect("/disciplinas");

  // Só PPCs do curso selecionado: o cadastro é sempre intra-curso.
  const ppcs = await db
    .select()
    .from(tables.ppc)
    .where(eq(tables.ppc.cursoId, cursoAtivo.id))
    .orderBy(asc(tables.ppc.ano));
  const ppcIds = ppcs.map((p) => p.id);
  const ppcSelecionado = ppcs.find((p) => String(p.ano) === ppcParam)?.id;

  // Sugestões dos autocompletes, a partir dos dados já cadastrados.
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

  // Disciplinas do curso (todos os PPCs dele) como candidatas a equivalente.
  const equivalenciaOpcoes = ppcIds.length
    ? (
        await db
          .select({
            id: tables.disciplina.id,
            nome: tables.disciplina.componenteCurricular,
            ppcId: tables.disciplina.ppcId,
          })
          .from(tables.disciplina)
          .where(inArray(tables.disciplina.ppcId, ppcIds))
          .orderBy(asc(tables.disciplina.componenteCurricular))
      ).map((d) => ({ id: d.id, nome: d.nome, ppcId: d.ppcId }))
    : [];

  return (
    <>
      <main className="flex-1">
        <Topbar
          titulo="FAC · Nova disciplina"
          subtitulo={
            <Link href="/disciplinas" className="hover:underline">
              ← Disciplinas
            </Link>
          }
        />

        <div className="mx-auto max-w-4xl px-6 py-8">
          {ppcs.length === 0 ? (
            <p className="text-ufsj-gray">
              Nenhum PPC cadastrado. Importe um PPC antes de cadastrar
              disciplinas.
            </p>
          ) : (
            <DisciplinaForm
              ppcs={ppcs}
              ppcSelecionado={ppcSelecionado}
              unidades={unidades}
              disciplinasNomes={disciplinasNomes}
              equivalenciaOpcoes={equivalenciaOpcoes}
            />
          )}
        </div>
      </main>
      <RodapeFacSessao />
    </>
  );
}
