import Link from "next/link";
import { asc, eq, inArray } from "drizzle-orm";
import { SeletorCurso } from "@/components/seletor-curso";
import { RodapeFacSessao } from "@/components/rodape-fac";
import { Topbar } from "@/components/topbar";
import { db, tables } from "@/db";
import {
  getUsuarioSessao,
  podeEditarCurso,
  temAcessoTodosCursos,
} from "@/lib/auth";
import { listarCursos, resolverCursoAtivo } from "@/lib/cursos";
import { resolverSemestre, semestreParam } from "@/lib/semestre";
import { SeletorSemestre } from "@/components/seletor-semestre";
import {
  AcoesOfertas,
  BarraEdicaoOfertas,
  ModoOfertasProvider,
} from "./ofertas-acoes";
import { TabelaOfertas } from "./tabela-ofertas";

export const dynamic = "force-dynamic";

export default async function OfertasPage({
  searchParams,
}: {
  searchParams: Promise<{ curso?: string; semestre?: string }>;
}) {
  const { curso: cursoParam, semestre: semestreParamUrl } = await searchParams;
  const usuario = await getUsuarioSessao();
  const cursos = await listarCursos();
  const cursoAtivo = await resolverCursoAtivo(cursoParam, usuario);
  const podeEditar =
    usuario !== null && podeEditarCurso(usuario, cursoAtivo.id);
  const { semestres, selecionado: ativo } = await resolverSemestre(
    cursoAtivo.id,
    semestreParamUrl,
  );
  // Coordenação e colegiado são presos ao próprio curso: nem veem o seletor.
  const seletorCurso =
    usuario !== null && temAcessoTodosCursos(usuario) ? (
      <SeletorCurso
        cursos={cursos.map((c) => ({ sigla: c.sigla, nome: c.nome }))}
        siglaAtiva={cursoAtivo.sigla}
      />
    ) : null;

  if (!ativo) {
    return (
      <main className="mx-auto max-w-3xl space-y-6 px-6 py-16 text-center">
        <div className="flex justify-center">{seletorCurso}</div>
        <p className="text-ufsj-gray">
          Nenhum semestre criado para {cursoAtivo.nome}.{" "}
          <Link
            href={`/graduacao?curso=${cursoAtivo.sigla}`}
            className="text-accent underline"
          >
            Crie um semestre
          </Link>{" "}
          para atribuir disciplinas.
        </p>
      </main>
    );
  }

  const seletor = (
    <>
      {seletorCurso}
      <SeletorSemestre
        semestres={semestres.map((s) => ({
          valor: semestreParam(s),
          rotulo: `${s.ano}/${s.numero}`,
          vigente: s.ativo,
        }))}
        valorAtivo={semestreParam(ativo)}
      />
    </>
  );

  const disciplinas = await db
    .select({ disciplina: tables.disciplina })
    .from(tables.disciplina)
    .innerJoin(tables.ppc, eq(tables.disciplina.ppcId, tables.ppc.id))
    .where(eq(tables.ppc.cursoId, cursoAtivo.id))
    .orderBy(
      asc(tables.disciplina.periodo),
      asc(tables.disciplina.componenteCurricular),
    )
    .then((rows) => rows.map((r) => r.disciplina));

  const ofertas = await db
    .select()
    .from(tables.oferta)
    .where(eq(tables.oferta.semestreId, ativo.id));
  const ofertaPorDisciplina = new Map(ofertas.map((o) => [o.disciplinaId, o]));

  const ofertaIds = ofertas.map((o) => o.id);
  const atribuicoes = ofertaIds.length
    ? await db
        .select({
          ofertaId: tables.ofertaProfessor.ofertaId,
          professorId: tables.professor.id,
          nome: tables.professor.nome,
        })
        .from(tables.ofertaProfessor)
        .innerJoin(
          tables.professor,
          eq(tables.ofertaProfessor.professorId, tables.professor.id),
        )
        .where(inArray(tables.ofertaProfessor.ofertaId, ofertaIds))
    : [];

  const professores = await db
    .select()
    .from(tables.professor)
    .orderBy(asc(tables.professor.nome));

  return (
    <ModoOfertasProvider>
      <main className="flex-1">
        <Topbar
          titulo={`FAC · Ofertas do semestre ${ativo.ano}/${ativo.numero}`}
          subtitulo={
            <Link href="/inicio" className="hover:underline">
              ← Início
            </Link>
          }
          acoes={<AcoesOfertas podeEditar={podeEditar} />}
        />
        <BarraEdicaoOfertas podeEditar={podeEditar} />

        <section className="mx-auto max-w-6xl space-y-6 px-6 py-8">
          {professores.length === 0 && (
            <p className="rounded border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              Cadastre professores em{" "}
              <Link href="/professores" className="underline">
                /professores
              </Link>{" "}
              para poder atribuí-los.
            </p>
          )}

          <TabelaOfertas
            podeEditar={podeEditar}
            seletorCurso={seletor}
            semestreId={ativo.id}
            professores={professores.map((p) => ({ id: p.id, nome: p.nome }))}
            linhas={disciplinas.map((d) => {
              const oferta = ofertaPorDisciplina.get(d.id);
              return {
                disciplinaId: d.id,
                componenteCurricular: d.componenteCurricular,
                periodo: d.periodo,
                curriculo: d.curriculo,
                ofertaId: oferta?.id ?? null,
                docentes: oferta
                  ? atribuicoes
                      .filter((a) => a.ofertaId === oferta.id)
                      .map((a) => ({
                        professorId: a.professorId,
                        nome: a.nome,
                      }))
                  : [],
              };
            })}
          />
        </section>
      </main>
      <RodapeFacSessao />
    </ModoOfertasProvider>
  );
}
