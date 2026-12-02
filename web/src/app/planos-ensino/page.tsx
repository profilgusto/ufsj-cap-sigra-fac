import Link from "next/link";
import { asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { SeletorCurso } from "@/components/seletor-curso";
import { RodapeFacSessao } from "@/components/rodape-fac";
import { Topbar } from "@/components/topbar";
import { db, tables } from "@/db";
import { redirect } from "next/navigation";
import {
  getUsuarioSessao,
  podeEditarCurso,
  podeUsarFerramentas,
  temAcessoTodosCursos,
  temPapel,
} from "@/lib/auth";
import { listarCursos, resolverCursoAtivo } from "@/lib/cursos";
import { statusPlano } from "@/lib/plano-status";
import { resolverSemestre, semestreParam } from "@/lib/semestre";
import { SeletorSemestre } from "@/components/seletor-semestre";
import { urlEdicao } from "@/lib/token";
import { BarraEdicaoPlanos, PlanosAcoes } from "./planos-acoes";
import { type PlanoAssinadoInfo } from "./plano-assinado";
import { TabelaPlanos, type LinhaPlano } from "./tabela-planos";

export const dynamic = "force-dynamic";

export default async function PlanosPage({
  searchParams,
}: {
  searchParams: Promise<{ curso?: string; semestre?: string }>;
}) {
  const { curso: cursoParam, semestre: semestreUrl } = await searchParams;
  const usuario = await getUsuarioSessao();
  if (!usuario) redirect("/login");
  // Ferramenta: o colegiado não a usa.
  if (!podeUsarFerramentas(usuario)) redirect("/inicio");

  const cursos = await listarCursos();
  const cursoAtivo = await resolverCursoAtivo(cursoParam, usuario);
  const podeEditar = podeEditarCurso(usuario, cursoAtivo.id);
  // Substituir um plano assinado já arquivado apaga o documento anterior: além
  // da edição do curso, exige o papel de coordenação (mesma regra da action).
  const podeSubstituirAssinado =
    podeEditar && temPapel(usuario.papel, "coordenacao");
  // Coordenação é presa ao próprio curso: nem vê o seletor.
  const seletor = temAcessoTodosCursos(usuario) ? (
    <SeletorCurso
      cursos={cursos.map((c) => ({ sigla: c.sigla, nome: c.nome }))}
      siglaAtiva={cursoAtivo.sigla}
    />
  ) : null;

  const { semestres, selecionado: ativo } = await resolverSemestre(
    cursoAtivo.id,
    semestreUrl,
  );

  if (!ativo) {
    return (
      <main className="mx-auto max-w-3xl space-y-6 px-6 py-16 text-center">
        <div className="flex justify-center">{seletor}</div>
        <p className="text-ufsj-gray">
          Nenhum semestre criado para {cursoAtivo.nome}.{" "}
          <Link
            href={`/graduacao?curso=${cursoAtivo.sigla}`}
            className="text-accent underline"
          >
            Crie um semestre
          </Link>{" "}
          para começar os planos de ensino.
        </p>
      </main>
    );
  }

  // Ofertas do semestre selecionado com os dados da disciplina.
  const ofertas = await db
    .select({
      id: tables.oferta.id,
      status: tables.oferta.status,
      linkEnviadoEm: tables.oferta.linkEnviadoEm,
      linkAbertoEm: tables.oferta.linkAbertoEm,
      rascunhoSalvoEm: tables.oferta.rascunhoSalvoEm,
      submetidoEm: tables.oferta.submetidoEm,
      revisaoAtualizadaEm: tables.oferta.revisaoAtualizadaEm,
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
    .where(eq(tables.oferta.semestreId, ativo.id))
    .orderBy(
      asc(tables.disciplina.periodo),
      asc(tables.disciplina.componenteCurricular),
    );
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

  // Tokens ativos (não revogados, não expirados). O link é por docente: cada
  // oferta pode ter vários, um por professor. Guardo o mais recente por docente
  // (para copiar cada link). O status do processo vem da máquina de estados da
  // própria oferta, não mais destes tokens.
  const tokens = ofertaIds.length
    ? await db
        .select({
          ofertaId: tables.tokenEdicao.ofertaId,
          professorId: tables.tokenEdicao.professorId,
          nome: tables.professor.nome,
          token: tables.tokenEdicao.token,
          criadoEm: tables.tokenEdicao.criadoEm,
          expiraEm: tables.tokenEdicao.expiraEm,
        })
        .from(tables.tokenEdicao)
        .innerJoin(
          tables.professor,
          eq(tables.tokenEdicao.professorId, tables.professor.id),
        )
        .where(isNull(tables.tokenEdicao.revogadoEm))
        .orderBy(desc(tables.tokenEdicao.criadoEm))
    : [];
  const linksPorOferta = new Map<string, { nome: string; url: string }[]>();
  const docenteVisto = new Set<string>();
  const agora = new Date();
  for (const t of tokens) {
    if (t.expiraEm <= agora) continue;
    // Uma URL por docente (a mais recente): a ordenação por emissão garante isso.
    const chave = `${t.ofertaId}:${t.professorId}`;
    if (docenteVisto.has(chave)) continue;
    docenteVisto.add(chave);
    const arr = linksPorOferta.get(t.ofertaId) ?? [];
    arr.push({ nome: t.nome, url: urlEdicao(t.token) });
    linksPorOferta.set(t.ofertaId, arr);
  }

  // PDF assinado já arquivado de cada oferta (no máximo um por oferta).
  const assinados = ofertaIds.length
    ? await db
        .select()
        .from(tables.planoAssinado)
        .where(inArray(tables.planoAssinado.ofertaId, ofertaIds))
    : [];
  const assinadoPorOferta = new Map<string, PlanoAssinadoInfo>();
  // Carimbo cru do envio, para o status "Plano assinado" (com hora).
  const assinadoEmPorOferta = new Map<string, Date>();
  for (const a of assinados) {
    assinadoEmPorOferta.set(a.ofertaId, a.enviadoEm);
    assinadoPorOferta.set(a.ofertaId, {
      nomeOriginal: a.nomeOriginal,
      tamanhoBytes: a.tamanhoBytes,
      enviadoPor: a.enviadoPor,
      enviadoEm: a.enviadoEm.toLocaleDateString("pt-BR", {
        timeZone: "America/Sao_Paulo",
      }),
    });
  }

  // Uma entrada por disciplina ofertada (oferta com ao menos um docente).
  const linhas = ofertas.filter(
    (o) => (docentesPorOferta.get(o.id)?.length ?? 0) > 0,
  );

  // Dados serializáveis para a tabela (client): os links de edição e o status do
  // processo são resolvidos aqui porque dependem de segredos/env do servidor.
  const dadosLinhas: LinhaPlano[] = linhas.map((o) => {
    const docentes = docentesPorOferta.get(o.id) ?? [];
    const status = statusPlano(o.status, {
      linkEnviadoEm: o.linkEnviadoEm,
      linkAbertoEm: o.linkAbertoEm,
      rascunhoSalvoEm: o.rascunhoSalvoEm,
      submetidoEm: o.submetidoEm,
      revisaoAtualizadaEm: o.revisaoAtualizadaEm,
      coletadoEm: o.coletadoEm,
      assinadoEm: assinadoEmPorOferta.get(o.id) ?? null,
    });
    return {
      id: o.id,
      status: o.status,
      componente: o.componenteCurricular,
      periodo: o.periodo,
      curriculo: o.curriculo,
      docentes,
      links: podeEditar ? (linksPorOferta.get(o.id) ?? []) : [],
      temToken: o.linkEnviadoEm !== null,
      statusTexto: status.texto,
      statusDetalhe: status.detalhe,
      statusCls: status.cls,
      statusOrdem: status.ordem,
      // Enviado o link, o plano já tem histórico para acompanhar.
      podeAbrirRevisao: o.status !== "aguardando_link",
      assinado: assinadoPorOferta.get(o.id) ?? null,
    };
  });

  return (
    <>
      <main className="flex-1">
        <Topbar
          titulo={`FAC · Planos de Ensino — ${ativo.ano}/${ativo.numero}`}
          subtitulo={
            <Link href="/inicio" className="hover:underline">
              ← Início
            </Link>
          }
          acoes={<PlanosAcoes podeEditar={podeEditar} />}
        />
        <BarraEdicaoPlanos podeEditar={podeEditar} />

        <section className="mx-auto max-w-6xl space-y-4 px-6 py-8">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            {seletor}
            <SeletorSemestre
              semestres={semestres.map((s) => ({
                valor: semestreParam(s),
                rotulo: `${s.ano}/${s.numero}`,
                vigente: s.ativo,
              }))}
              valorAtivo={semestreParam(ativo)}
            />
          </div>

          {linhas.length === 0 ? (
            <p className="rounded border border-ufsj-gray/30 bg-card px-4 py-6 text-center text-sm text-ufsj-gray">
              Nenhuma disciplina ofertada ainda. Atribua professores às
              disciplinas em{" "}
              <Link
                href={`/ofertas?curso=${cursoAtivo.sigla}`}
                className="text-accent underline"
              >
                Ofertas do Semestre
              </Link>{" "}
              para iniciar os planos de ensino.
            </p>
          ) : (
            <TabelaPlanos
              linhas={dadosLinhas}
              podeEditar={podeEditar}
              cursoId={cursoAtivo.id}
              cursoSigla={cursoAtivo.sigla}
              semestreId={ativo.id}
              podeSubstituirAssinado={podeSubstituirAssinado}
            />
          )}
        </section>
      </main>
      <RodapeFacSessao />
    </>
  );
}
