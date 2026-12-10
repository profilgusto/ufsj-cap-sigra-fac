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
import {
  listarCursos,
  nomeCursoAbreviado,
  resolverCursoAtivo,
} from "@/lib/cursos";
import { resolverSemestre, semestreParam } from "@/lib/semestre";
import { gradeEfetiva } from "@/lib/ppc-grade-db";
import { sufixosDeTurma } from "@/lib/oferta";
import { disciplinaNaGrade } from "@/lib/ppc-grade";
import { SeletorSemestre } from "@/components/seletor-semestre";
import {
  AcoesOfertas,
  BarraEdicaoOfertas,
  ModoOfertasProvider,
} from "./ofertas-acoes";
import { TabelaOfertas, type LinhaOferta } from "./tabela-ofertas";
import type { ConjuntoDisciplinas } from "../disciplinas/disciplinas-quick-info";
import type { ItemEquivalencia } from "../disciplinas/equivalencias";


export const metadata = { title: "Ofertas do semestre" };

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
            href={`/graduacao`}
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

  const disciplinasDoCurso = await db
    .select({ disciplina: tables.disciplina, ppcAno: tables.ppc.ano })
    .from(tables.disciplina)
    .innerJoin(tables.ppc, eq(tables.disciplina.ppcId, tables.ppc.id))
    .where(eq(tables.ppc.cursoId, cursoAtivo.id))
    .orderBy(
      asc(tables.disciplina.periodo),
      asc(tables.disciplina.componenteCurricular),
    );

  // Caixa de informações rápidas (a mesma de /disciplinas): disciplinas de
  // cada PPC do curso + equivalentes entre currículos.
  const conjuntosPorAno = new Map<number, ConjuntoDisciplinas>();
  for (const r of disciplinasDoCurso) {
    const d = r.disciplina;
    let conjunto = conjuntosPorAno.get(r.ppcAno);
    if (!conjunto) {
      conjunto = { disciplinas: [], anoPpc: r.ppcAno };
      conjuntosPorAno.set(r.ppcAno, conjunto);
    }
    conjunto.disciplinas.push({
      id: d.id,
      componenteCurricular: d.componenteCurricular,
      periodo: d.periodo,
      chTotal: d.chTotal,
      chTeorica: d.chTeorica,
      chPratica: d.chPratica,
      unidadeAcademica: d.unidadeAcademica,
      natureza: d.natureza,
      preRequisito: d.preRequisito,
      correquisito: d.correquisito,
    });
  }
  const conjuntosInfo = [...conjuntosPorAno.values()];
  const infoPorId = new Map(
    disciplinasDoCurso.map((r) => [r.disciplina.id, r.disciplina]),
  );
  const equivalentesPorId: Record<string, ItemEquivalencia[]> = {};
  const ligar = (de: string, para: string) => {
    const alvo = infoPorId.get(para);
    if (!alvo) return;
    (equivalentesPorId[de] ??= []).push({
      id: alvo.id,
      nome: alvo.componenteCurricular,
      ch: alvo.chTotal,
    });
  };
  for (const p of await db.select().from(tables.disciplinaEquivalencia)) {
    if (!infoPorId.has(p.disciplinaAId) || !infoPorId.has(p.disciplinaBId))
      continue;
    ligar(p.disciplinaAId, p.disciplinaBId);
    ligar(p.disciplinaBId, p.disciplinaAId);
  }

  const ofertas = await db
    .select()
    .from(tables.oferta)
    .where(eq(tables.oferta.semestreId, ativo.id))
    .orderBy(asc(tables.oferta.criadoEm), asc(tables.oferta.id));
  // Uma disciplina pode ter várias ofertas (turmas) no semestre; já em ordem
  // de criação, que é a ordem de "Turma A", "Turma B"…
  const ofertasPorDisciplina = new Map<string, (typeof ofertas)[number][]>();
  for (const o of ofertas) {
    const arr = ofertasPorDisciplina.get(o.disciplinaId);
    if (arr) arr.push(o);
    else ofertasPorDisciplina.set(o.disciplinaId, [o]);
  }
  const sufixosTurma = sufixosDeTurma(ofertas);

  // "PPC por período" do semestre: cada período oferta as disciplinas do PPC
  // vigente nele (ex.: 9º período no PPC 2010 em 2026/2). Optativas valem
  // sempre; disciplina que já tem oferta no semestre continua aparecendo.
  const grade = await gradeEfetiva(cursoAtivo.id, ativo.id);
  const disciplinas = disciplinasDoCurso
    .filter(
      (r) =>
        disciplinaNaGrade(r.disciplina.periodo, r.ppcAno, grade.anos) ||
        ofertasPorDisciplina.has(r.disciplina.id),
    )
    .map((r) => r.disciplina);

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
          titulo={`FAC - Ofertas do semestre ${ativo.ano}/${ativo.numero} - ${nomeCursoAbreviado(cursoAtivo.nome)}`}
          subtitulo={
            <Link href="/inicio" className="hover:underline">
              ← Início
            </Link>
          }
          acoes={<AcoesOfertas podeEditar={podeEditar} />}
        />
        <BarraEdicaoOfertas
          podeEditar={podeEditar}
          semestre={`${ativo.ano}/${ativo.numero}`}
        />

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
            semestreRotulo={`${ativo.ano}/${ativo.numero}`}
            conjuntosInfo={conjuntosInfo}
            equivalentesPorId={equivalentesPorId}
            professores={professores.map((p) => ({ id: p.id, nome: p.nome }))}
            linhas={disciplinas.flatMap((d): LinhaOferta[] => {
              const doDisciplina = ofertasPorDisciplina.get(d.id);
              const base = {
                disciplinaId: d.id,
                componenteCurricular: d.componenteCurricular,
                periodo: d.periodo,
                curriculo: d.curriculo,
              };
              // Não ofertada: uma linha só, sem oferta.
              if (!doDisciplina) {
                return [
                  {
                    ...base,
                    turma: "",
                    ofertaId: null,
                    ofertada: false,
                    docentes: [],
                  },
                ];
              }
              // Ofertada: uma linha por oferta (turma).
              return doDisciplina.map((oferta) => ({
                ...base,
                turma: sufixosTurma.get(oferta.id) ?? "",
                ofertaId: oferta.id,
                ofertada: true,
                docentes: atribuicoes
                  .filter((a) => a.ofertaId === oferta.id)
                  .map((a) => ({
                    professorId: a.professorId,
                    nome: a.nome,
                  })),
              }));
            })}
          />
        </section>
      </main>
      <RodapeFacSessao />
    </ModoOfertasProvider>
  );
}
