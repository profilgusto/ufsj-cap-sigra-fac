import Link from "next/link";
import { and, asc, desc, eq, inArray, isNull, or } from "drizzle-orm";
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
import {
  listarCursos,
  nomeCursoAbreviado,
  resolverCursoAtivo,
} from "@/lib/cursos";
import { statusPlano } from "@/lib/plano-status";
import { sufixosDoSemestre } from "@/lib/oferta";
import { resolverSemestre, semestreParam } from "@/lib/semestre";
import { SeletorSemestre } from "@/components/seletor-semestre";
import { assinarTokenEdicao, urlEdicao } from "@/lib/token";
import {
  BarraEdicaoPlanos,
  ModoPlanosProvider,
  PlanosAcoes,
} from "./planos-acoes";
import { type PlanoAssinadoInfo } from "./plano-assinado";
import { EstatisticasPlanos } from "./estatisticas-planos";
import { TabelaPlanos, type LinhaPlano } from "./tabela-planos";


export const metadata = { title: "Planos de ensino" };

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
  // Substituir um plano assinado já arquivado troca o titular (o anterior é
  // preservado): além da edição do curso, exige o papel de coordenação (mesma
  // regra da action).
  const podeSubstituirAssinado =
    podeEditar && temPapel(usuario.papel, "coordenacao");
  // Reinicializar apaga conteúdo e PDFs: só o admin (mesma regra das actions).
  const podeReiniciar = podeEditar && usuario.papel === "admin";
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
            href={`/graduacao`}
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
    .where(eq(tables.oferta.semestreId, ativo.id))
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
          professorId: tables.professor.id,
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
  const docentesIdPorOferta = new Map<
    string,
    { professorId: string; nome: string }[]
  >();
  for (const a of atribuicoes) {
    const arr = docentesPorOferta.get(a.ofertaId) ?? [];
    arr.push(a.nome);
    docentesPorOferta.set(a.ofertaId, arr);
    const ids = docentesIdPorOferta.get(a.ofertaId) ?? [];
    ids.push({ professorId: a.professorId, nome: a.nome });
    docentesIdPorOferta.set(a.ofertaId, ids);
  }

  // Link de edição ativo (não revogado, não expirado) de cada docente da
  // oferta: o mais recente. Só a coordenação os vê (são segredos de acesso).
  const urlPorDocente = new Map<string, string>();
  if (podeEditar && ofertaIds.length) {
    const tokens = await db
      .select({
        ofertaId: tables.tokenEdicao.ofertaId,
        professorId: tables.tokenEdicao.professorId,
        jwtJti: tables.tokenEdicao.jwtJti,
        expiraEm: tables.tokenEdicao.expiraEm,
      })
      .from(tables.tokenEdicao)
      .where(
        and(
          inArray(tables.tokenEdicao.ofertaId, ofertaIds),
          isNull(tables.tokenEdicao.revogadoEm),
        ),
      )
      .orderBy(desc(tables.tokenEdicao.criadoEm));
    const agora = new Date();
    for (const t of tokens) {
      if (t.expiraEm <= agora) continue;
      // A ordenação por emissão garante que o primeiro visto é o mais recente.
      const chave = `${t.ofertaId}:${t.professorId}`;
      if (!urlPorDocente.has(chave)) {
        const token = await assinarTokenEdicao({
          ofertaId: t.ofertaId,
          professorId: t.professorId,
          jwtJti: t.jwtJti,
          expiraEm: t.expiraEm,
        });
        urlPorDocente.set(chave, urlEdicao(token));
      }
    }
  }

  // PDF assinado já arquivado de cada oferta (no máximo um por oferta).
  const assinados = ofertaIds.length
    ? await db
        .select()
        .from(tables.planoAssinado)
        .where(inArray(tables.planoAssinado.ofertaId, ofertaIds))
    : [];
  const assinadoPorOferta = new Map<string, PlanoAssinadoInfo>();
  // Carimbo cru do envio, para o status "Plano finalizado" (com hora).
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

  // Revisores possíveis (colegiado e coordenação ativos do curso) e os já
  // atribuídos a cada plano. Só quem edita o curso os vê.
  const rotuloPapel: Record<string, string> = {
    colegiado: "Colegiado",
    coordenacao: "Coordenação",
    admin: "Admin",
  };
  const opcoesRevisor = podeEditar
    ? (
        await db
          .select({
            id: tables.usuario.id,
            nome: tables.usuario.nome,
            papel: tables.usuario.papel,
          })
          .from(tables.usuario)
          .where(
            and(
              eq(tables.usuario.ativo, true),
              or(
                // Colegiado e coordenação do curso em questão…
                and(
                  eq(tables.usuario.cursoId, cursoAtivo.id),
                  inArray(tables.usuario.papel, ["colegiado", "coordenacao"]),
                ),
                // …e admin, que atua em todos os cursos.
                eq(tables.usuario.papel, "admin"),
              ),
            ),
          )
          .orderBy(asc(tables.usuario.nome))
      ).map((u) => ({
        id: u.id,
        nome: u.nome,
        detalhe: rotuloPapel[u.papel] ?? u.papel,
      }))
    : [];
  const revisoresPorOferta = new Map<
    string,
    { usuarioId: string; nome: string; detalhe: string }[]
  >();
  if (podeEditar && ofertaIds.length) {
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
      arr.push({
        usuarioId: r.usuarioId,
        nome: r.nome,
        detalhe: rotuloPapel[r.papel] ?? r.papel,
      });
      revisoresPorOferta.set(r.ofertaId, arr);
    }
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
      aprovadoEm: o.aprovadoEm,
      coletadoEm: o.coletadoEm,
      assinadoEm: assinadoEmPorOferta.get(o.id) ?? null,
    });
    return {
      id: o.id,
      status: o.status,
      componente: `${o.componenteCurricular}${sufixosTurma.get(o.id) ?? ""}`,
      periodo: o.periodo,
      curriculo: o.curriculo,
      docentes,
      docentesLink: podeEditar
        ? (docentesIdPorOferta.get(o.id) ?? []).map((d) => ({
            professorId: d.professorId,
            nome: d.nome,
            url: urlPorDocente.get(`${o.id}:${d.professorId}`) ?? null,
          }))
        : [],
      statusTexto: status.texto,
      statusDetalhe: status.detalhe,
      statusCls: status.cls,
      statusBanner: status.banner,
      statusBannerCls: status.bannerCls,
      statusOrdem: status.ordem,
      // Enviado o link, o plano já tem histórico para acompanhar.
      podeAbrirRevisao: o.status !== "aguardando_link",
      assinado: assinadoPorOferta.get(o.id) ?? null,
      revisores: revisoresPorOferta.get(o.id) ?? [],
    };
  });

  return (
    <ModoPlanosProvider>
      <main className="flex-1">
        <Topbar
          titulo={"FAC · Planos de Ensino"}
          subtitulo={
            <Link href="/inicio" className="hover:underline">
              ← Início
            </Link>
          }
          acoes={<PlanosAcoes podeEditar={podeEditar} />}
        />
        <BarraEdicaoPlanos
          podeEditar={podeEditar}
          podeReiniciar={podeReiniciar}
        />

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

          {linhas.length > 0 && (
            <EstatisticasPlanos ordens={dadosLinhas.map((l) => l.statusOrdem)} />
          )}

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
              podeReiniciar={podeReiniciar}
              cursoId={cursoAtivo.id}
              cursoSigla={cursoAtivo.sigla}
              semestreId={ativo.id}
              semestreRotulo={`${ativo.ano}/${ativo.numero}`}
              cursoNome={nomeCursoAbreviado(cursoAtivo.nome)}
              podeSubstituirAssinado={podeSubstituirAssinado}
              opcoesRevisor={opcoesRevisor}
            />
          )}
        </section>
      </main>
      <RodapeFacSessao />
    </ModoPlanosProvider>
  );
}
