import Link from "next/link";
import { and, asc, eq, inArray } from "drizzle-orm";
import { redirect } from "next/navigation";
import { RodapeFacSessao } from "@/components/rodape-fac";
import { SeletorSemestre } from "@/components/seletor-semestre";
import { Topbar } from "@/components/topbar";
import { db, tables } from "@/db";
import { getUsuarioSessao, temAcessoTodosCursos } from "@/lib/auth";
import {
  listarCursos,
  nomeCursoAbreviado,
  resolverCursoAtivo,
} from "@/lib/cursos";
import { SeletorCurso } from "@/components/seletor-curso";
import { statusPlano } from "@/lib/plano-status";
import { sufixosDoSemestre } from "@/lib/oferta";
import { resolverSemestre, semestreParam } from "@/lib/semestre";
import type { LinhaPlano } from "@/app/planos-ensino/tabela-planos";
import { TabelaRevisao } from "./tabela-revisao";


export const metadata = { title: "Analisar planos de ensino" };

export const dynamic = "force-dynamic";

/**
 * Revisão dos planos de ensino pelo colegiado do curso: lista, por semestre,
 * só os planos à espera de revisão ("Plano submetido" e "Revisão submetida").
 * Cada linha abre o modal de revisão, onde o plano é devolvido ao docente ou
 * marcado como válido. O colegiado é preso ao próprio curso.
 */
export default async function RevisarPlanosEnsinoPage({
  searchParams,
}: {
  searchParams: Promise<{ curso?: string; semestre?: string }>;
}) {
  const { curso: cursoParam, semestre: semestreUrl } = await searchParams;
  const usuario = await getUsuarioSessao();
  if (!usuario) redirect("/login");

  const cursoAtivo = await resolverCursoAtivo(cursoParam, usuario);
  // Coordenação e colegiado são presos ao próprio curso: nem veem o seletor.
  const seletorCurso = temAcessoTodosCursos(usuario) ? (
    <SeletorCurso
      cursos={(await listarCursos()).map((c) => ({
        sigla: c.sigla,
        nome: c.nome,
      }))}
      siglaAtiva={cursoAtivo.sigla}
    />
  ) : null;
  const { semestres, selecionado: ativo } = await resolverSemestre(
    cursoAtivo.id,
    semestreUrl,
  );

  const cabecalho = () => (
    <Topbar
      titulo="FAC · Analisar Planos de Ensino"
      subtitulo={
        <Link href="/inicio" className="hover:underline">
          ← Início
        </Link>
      }
    />
  );

  if (!ativo) {
    return (
      <>
        <main className="flex-1">
          {cabecalho()}
          <section className="mx-auto max-w-3xl space-y-6 px-6 py-16 text-center">
            <div className="flex justify-center">{seletorCurso}</div>
            <p className="text-ufsj-gray">
              Nenhum semestre criado para {cursoAtivo.nome}.
            </p>
          </section>
        </main>
        <RodapeFacSessao />
      </>
    );
  }

  // Ofertas do semestre à espera de revisão, com os dados da disciplina.
  const ofertas = await db
    .select({
      id: tables.oferta.id,
      status: tables.oferta.status,
      linkEnviadoEm: tables.oferta.linkEnviadoEm,
      linkAbertoEm: tables.oferta.linkAbertoEm,
      rascunhoSalvoEm: tables.oferta.rascunhoSalvoEm,
      submetidoEm: tables.oferta.submetidoEm,
      revisaoAtualizadaEm: tables.oferta.revisaoAtualizadaEm,
      aprovadoEm: tables.oferta.aprovadoEm,
      coletadoEm: tables.oferta.coletadoEm,
      componenteCurricular: tables.disciplina.componenteCurricular,
      periodo: tables.disciplina.periodo,
      curriculo: tables.disciplina.curriculo,
    })
    .from(tables.oferta)
    .innerJoin(
      tables.disciplina,
      eq(tables.oferta.disciplinaId, tables.disciplina.id),
    )
    .where(
      and(
        eq(tables.oferta.semestreId, ativo.id),
        eq(tables.oferta.status, "aguardando_revisao"),
      ),
    )
    .orderBy(
      asc(tables.disciplina.periodo),
      asc(tables.disciplina.componenteCurricular),
      asc(tables.oferta.criadoEm),
    );
  const sufixosTurma = await sufixosDoSemestre(ativo.id);
  const ofertaIds = ofertas.map((o) => o.id);

  const atribuicoes = ofertaIds.length
    ? await db
        .select({
          ofertaId: tables.ofertaProfessor.ofertaId,
          nome: tables.professor.nome,
        })
        .from(tables.ofertaProfessor)
        .innerJoin(
          tables.professor,
          eq(tables.ofertaProfessor.professorId, tables.professor.id),
        )
        .where(inArray(tables.ofertaProfessor.ofertaId, ofertaIds))
        .orderBy(asc(tables.professor.nome))
    : [];
  const docentesPorOferta = new Map<string, string[]>();
  for (const a of atribuicoes) {
    const arr = docentesPorOferta.get(a.ofertaId) ?? [];
    arr.push(a.nome);
    docentesPorOferta.set(a.ofertaId, arr);
  }

  // Revisores (analistas) atribuídos a cada plano.
  const revisoresPorOferta = new Map<
    string,
    { usuarioId: string; nome: string; detalhe: string }[]
  >();
  if (ofertaIds.length) {
    const atribuidos = await db
      .select({
        ofertaId: tables.ofertaRevisor.ofertaId,
        usuarioId: tables.usuario.id,
        nome: tables.usuario.nome,
        papel: tables.usuario.papel,
      })
      .from(tables.ofertaRevisor)
      .innerJoin(
        tables.usuario,
        eq(tables.ofertaRevisor.usuarioId, tables.usuario.id),
      )
      .where(inArray(tables.ofertaRevisor.ofertaId, ofertaIds))
      .orderBy(asc(tables.usuario.nome));
    for (const r of atribuidos) {
      const arr = revisoresPorOferta.get(r.ofertaId) ?? [];
      arr.push({ usuarioId: r.usuarioId, nome: r.nome, detalhe: r.papel });
      revisoresPorOferta.set(r.ofertaId, arr);
    }
  }

  const linhas: LinhaPlano[] = ofertas.map((o) => {
    const status = statusPlano(o.status, {
      linkEnviadoEm: o.linkEnviadoEm,
      linkAbertoEm: o.linkAbertoEm,
      rascunhoSalvoEm: o.rascunhoSalvoEm,
      submetidoEm: o.submetidoEm,
      revisaoAtualizadaEm: o.revisaoAtualizadaEm,
      aprovadoEm: o.aprovadoEm,
      coletadoEm: o.coletadoEm,
      assinadoEm: null,
    });
    return {
      id: o.id,
      status: o.status,
      componente: `${o.componenteCurricular}${sufixosTurma.get(o.id) ?? ""}`,
      periodo: o.periodo,
      curriculo: o.curriculo,
      docentes: docentesPorOferta.get(o.id) ?? [],
      // O colegiado não vê links de edição (são segredos de acesso).
      docentesLink: [],
      statusTexto: status.texto,
      statusDetalhe: status.detalhe,
      statusCls: status.cls,
      statusBanner: status.banner,
      statusBannerCls: status.bannerCls,
      statusOrdem: status.ordem,
      podeAbrirRevisao: true,
      assinado: null,
      revisores: revisoresPorOferta.get(o.id) ?? [],
    };
  });

  return (
    <>
      <main className="flex-1">
        {cabecalho()}

        {/* Só avisa quando há plano atribuído ao usuário na lista. */}
        {linhas.some((l) =>
          l.revisores.some((r) => r.usuarioId === usuario.id),
        ) && (
          <div
            role="note"
            className="border-b border-amber-300 bg-amber-50 px-6 py-2 text-center text-sm text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300"
          >
            Os planos de ensino atribuídos a você aparecem com o fundo
            destacado em laranja. Fique à vontade para revisar qualquer plano de
            ensino da lista, mesmo os que não estão atribuídos a você.
          </div>
        )}

        <section className="mx-auto max-w-6xl space-y-4 px-6 py-8">

          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            {seletorCurso}
            <SeletorSemestre
              semestres={semestres.map((s) => ({
                valor: semestreParam(s),
                rotulo: `${s.ano}/${s.numero}`,
                vigente: s.ativo,
              }))}
              valorAtivo={semestreParam(ativo)}
            />
          </div>

          <TabelaRevisao
            linhas={linhas}
            usuarioId={usuario.id}
            semPdf={usuario.papel === "colegiado"}
            semestreRotulo={`${ativo.ano}/${ativo.numero}`}
            cursoNome={nomeCursoAbreviado(cursoAtivo.nome)}
          />
        </section>
      </main>
      <RodapeFacSessao />
    </>
  );
}
