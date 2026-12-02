import Link from "next/link";
import { and, desc, eq, inArray } from "drizzle-orm";
import { redirect } from "next/navigation";
import { SeletorCurso } from "@/components/seletor-curso";
import { RodapeFacSessao } from "@/components/rodape-fac";
import { Topbar } from "@/components/topbar";
import { db, tables } from "@/db";
import {
  getUsuarioSessao,
  podeEditarCurso,
  podeExcluirSolicitacoes,
  podeVerDadosSensiveis,
} from "@/lib/auth";
import { listarCursos, resolverCursoAtivo } from "@/lib/cursos";
import { carregarInfoDisciplinas } from "@/lib/disciplinas-info";
import { listarCatalogoDisciplinas } from "@/lib/disciplinas-opcoes";
import { semestreAtivo } from "@/lib/semestre";
import { parseSelecao, TODOS_STATUS, TODOS_TIPOS } from "@/lib/solicitacoes";
import { EfetivacaoAutomatica } from "./efetivacao-automatica";
import { BarraEdicaoInscricoes, InscricoesAcoes } from "./inscricoes-acoes";
import { JanelaToggle } from "./janela-toggle";
import { LinkFormulario } from "./link-formulario";
import { ProgramacaoJanela } from "./programacao-janela";
import { SolicitacoesPainel } from "./solicitacoes-painel";

export const dynamic = "force-dynamic";

export default async function SolicitacoesPage({
  searchParams,
}: {
  searchParams: Promise<{ curso?: string; status?: string; tipo?: string }>;
}) {
  const sp = await searchParams;
  const statusSel = parseSelecao(sp.status, TODOS_STATUS);
  const tipoSel = parseSelecao(sp.tipo, TODOS_TIPOS);

  const usuario = await getUsuarioSessao();
  if (!usuario) redirect("/login");
  // Dados sensíveis de discentes: vedados ao papel "visualização".
  if (!podeVerDadosSensiveis(usuario)) redirect("/inicio");

  const cursos = await listarCursos();
  // Coordenação de curso fica travada no próprio curso; admin/SIGRA escolhem.
  const travadoNoProprio = usuario.papel === "coordenacao" && usuario.cursoId;
  const cursoAtivo = travadoNoProprio
    ? (cursos.find((c) => c.id === usuario.cursoId) ??
      (await resolverCursoAtivo(undefined, usuario)))
    : await resolverCursoAtivo(sp.curso, usuario);

  const ativo = await semestreAtivo(cursoAtivo.id);
  const podeGerirJanela = podeEditarCurso(usuario, cursoAtivo.id);
  const podeEditar = await podeExcluirSolicitacoes();

  // Seleção vazia explícita (o chip "Nenhum") não bate com nada — evita
  // até consultar o banco.
  const semResultado = statusSel?.length === 0 || tipoSel?.length === 0;

  const filtros = ativo
    ? [
        eq(tables.solicitacao.semestreId, ativo.id),
        ...(statusSel?.length
          ? [inArray(tables.solicitacao.status, statusSel)]
          : []),
        ...(tipoSel?.length ? [inArray(tables.solicitacao.tipo, tipoSel)] : []),
      ]
    : [];

  const solicitacoes =
    ativo && !semResultado
      ? await db
          .select()
          .from(tables.solicitacao)
          .where(and(...filtros))
          .orderBy(desc(tables.solicitacao.criadoEm))
      : [];

  // Período de ingresso dos solicitantes (para a visão por disciplina) — a
  // solicitação só guarda a matrícula, então cruza com a lista de alunos
  // sincronizada do SIGAA. Ausente = discente fora da lista atual.
  const matriculas = [...new Set(solicitacoes.map((s) => s.matricula))];
  const alunos = matriculas.length
    ? await db
        .select({
          matricula: tables.aluno.matricula,
          periodoIngresso: tables.aluno.periodoIngresso,
        })
        .from(tables.aluno)
        .where(inArray(tables.aluno.matricula, matriculas))
    : [];
  const periodoPorMatricula = Object.fromEntries(
    alunos.map((a) => [a.matricula, a.periodoIngresso]),
  );

  // Catálogo real de disciplinas, para casar corretamente o texto legado de
  // `disciplinasMatricula` na visão por disciplina (ver disciplinasMatriculaEstruturadas).
  const catalogoDisciplinas = await listarCatalogoDisciplinas(cursoAtivo.id);

  // Estrutura curricular do curso, para os nomes de disciplinas citados nas
  // solicitações abrirem a mesma caixa de informações rápidas de /disciplinas.
  const infoDisciplinas = await carregarInfoDisciplinas(cursoAtivo.id);

  return (
    <>
      <main className="flex-1">
        <Topbar
          titulo={`FAC · Inscrição Periódica${ativo ? ` — ${ativo.ano}/${ativo.numero}` : ""}`}
          subtitulo={
            <Link href="/inicio" className="hover:underline">
              ← Início
            </Link>
          }
          acoes={<InscricoesAcoes podeEditar={podeEditar} />}
        />
        <BarraEdicaoInscricoes podeEditar={podeEditar} />

        <section className="mx-auto max-w-6xl space-y-4 px-6 py-8">
          {!travadoNoProprio && (
            <SeletorCurso
              cursos={cursos.map((c) => ({ sigla: c.sigla, nome: c.nome }))}
              siglaAtiva={cursoAtivo.sigla}
            />
          )}
          {!ativo ? (
            <p className="rounded border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              Nenhum semestre ativo para {cursoAtivo.nome}. Ative um semestre em{" "}
              <Link
                href={`/semestres?curso=${cursoAtivo.sigla}`}
                className="underline"
              >
                /semestres
              </Link>{" "}
              para receber solicitações.
            </p>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-ufsj-gray/30 bg-card px-4 py-4 shadow-sm">
              <div className="flex items-start gap-4">
                <p className="self-center text-base font-medium">
                  Formulário de inscrição
                </p>
                <div className="h-14 w-px flex-none bg-ufsj-gray/25" />
                <div className="flex w-48 flex-none flex-col items-center gap-1.5">
                  <span className="text-xs font-medium uppercase tracking-wide text-ufsj-gray">
                    Situação do formulário
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      ativo.inscricoesAbertas
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-rose-100 text-rose-800"
                    }`}
                  >
                    {ativo.inscricoesAbertas
                      ? "aceitando solicitações"
                      : "fechado"}
                  </span>
                  {podeGerirJanela && (
                    <JanelaToggle
                      aberta={ativo.inscricoesAbertas}
                      semestreId={ativo.id}
                    />
                  )}
                </div>
                {podeGerirJanela && (
                  <>
                    <div className="h-14 w-px flex-none bg-ufsj-gray/25" />
                    <ProgramacaoJanela
                      aberta={ativo.inscricoesAbertas}
                      semestreId={ativo.id}
                      programadoEm={ativo.inscricoesProgramadoEm}
                      programadoAbrir={ativo.inscricoesProgramadoAbrir}
                    />
                    <EfetivacaoAutomatica
                      programadoEm={ativo.inscricoesProgramadoEm}
                    />
                  </>
                )}
              </div>
              <div className="flex items-center gap-4">
                <div className="h-14 w-px flex-none bg-ufsj-gray/25" />
                <LinkFormulario />
              </div>
            </div>
          )}

          <SolicitacoesPainel
            solicitacoes={solicitacoes}
            statusSel={statusSel}
            tipoSel={tipoSel}
            periodoPorMatricula={periodoPorMatricula}
            catalogoDisciplinas={catalogoDisciplinas}
            infoDisciplinas={infoDisciplinas}
            cursoSigla={cursoAtivo.sigla}
          />
        </section>
      </main>
      <RodapeFacSessao />
    </>
  );
}
