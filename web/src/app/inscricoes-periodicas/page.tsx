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
  podeUsarFerramentas,
  temAcessoTodosCursos,
} from "@/lib/auth";
import {
  listarCursos,
  nomeCursoAbreviado,
  resolverCursoAtivo,
} from "@/lib/cursos";
import { carregarInfoDisciplinas } from "@/lib/disciplinas-info";
import { listarCatalogoDisciplinas } from "@/lib/disciplinas-opcoes";
import { resolverSemestre, semestreParam } from "@/lib/semestre";
import { SeletorSemestre } from "@/components/seletor-semestre";
import { parseSelecao, TODOS_STATUS, TODOS_TIPOS } from "@/lib/solicitacoes";
import { EfetivacaoAutomatica } from "./efetivacao-automatica";
import { BarraEdicaoInscricoes, InscricoesAcoes } from "./inscricoes-acoes";
import { JanelaToggle } from "./janela-toggle";
import { LinkFormulario } from "./link-formulario";
import { ProgramacaoJanela } from "./programacao-janela";
import { SolicitacoesPainel } from "./solicitacoes-painel";


export const metadata = { title: "Inscrição periódica" };

export const dynamic = "force-dynamic";

export default async function SolicitacoesPage({
  searchParams,
}: {
  searchParams: Promise<{
    curso?: string;
    semestre?: string;
    status?: string;
    tipo?: string;
  }>;
}) {
  const sp = await searchParams;
  const statusSel = parseSelecao(sp.status, TODOS_STATUS);
  const tipoSel = parseSelecao(sp.tipo, TODOS_TIPOS);

  const usuario = await getUsuarioSessao();
  if (!usuario) redirect("/login");
  // Ferramenta (com dados pessoais de discentes): o colegiado não a usa.
  if (!podeUsarFerramentas(usuario)) redirect("/inicio");

  const cursos = await listarCursos();
  // Coordenação fica presa ao próprio curso (`?curso=` é ignorado em
  // `resolverCursoAtivo`); admin e SIGRA escolhem.
  const travadoNoProprio = !temAcessoTodosCursos(usuario);
  const cursoAtivo = await resolverCursoAtivo(sp.curso, usuario);

  const { semestres, selecionado: ativo } = await resolverSemestre(
    cursoAtivo.id,
    sp.semestre,
  );
  // O formulário público atende só o semestre vigente: a janela (abrir/fechar,
  // programar) e o link só fazem sentido nele.
  const ehVigente = ativo?.ativo === true;
  const podeGerirJanela = podeEditarCurso(usuario, cursoAtivo.id) && ehVigente;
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

  // Semestre de ingresso dos solicitantes (para a visão por disciplina) — a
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
          titulo="FAC · Inscrição Periódica"
          subtitulo={
            <Link href="/inicio" className="hover:underline">
              ← Início
            </Link>
          }
          acoes={<InscricoesAcoes podeEditar={podeEditar} />}
        />
        <BarraEdicaoInscricoes
          podeEditar={podeEditar}
          formulario={
            ativo && ehVigente ? (
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4">
                <div className="flex items-start gap-4">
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
            ) : null
          }
        />

        <section className="mx-auto max-w-6xl space-y-4 px-6 py-8">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            {!travadoNoProprio && (
              <SeletorCurso
                cursos={cursos.map((c) => ({ sigla: c.sigla, nome: c.nome }))}
                siglaAtiva={cursoAtivo.sigla}
              />
            )}
            {ativo && (
              <SeletorSemestre
                semestres={semestres.map((s) => ({
                  valor: semestreParam(s),
                  rotulo: `${s.ano}/${s.numero}`,
                  vigente: s.ativo,
                }))}
                valorAtivo={semestreParam(ativo)}
              />
            )}
          </div>
          {!ativo ? (
            <p className="rounded border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              Nenhum semestre criado para {cursoAtivo.nome}. Crie um semestre em{" "}
              <Link
                href={`/graduacao`}
                className="underline"
              >
                Gerenciar graduação
              </Link>{" "}
              para receber solicitações.
            </p>
          ) : !ehVigente ? (
            <p className="rounded border border-ufsj-gray/30 bg-card px-4 py-3 text-sm text-ufsj-gray">
              Você está vendo as solicitações de um semestre que não é o vigente.
              O formulário de inscrição só recebe solicitações do semestre
              vigente — selecione-o acima para gerir a janela e o link.
            </p>
          ) : null}

          <SolicitacoesPainel
            solicitacoes={solicitacoes}
            statusSel={statusSel}
            tipoSel={tipoSel}
            periodoPorMatricula={periodoPorMatricula}
            catalogoDisciplinas={catalogoDisciplinas}
            infoDisciplinas={infoDisciplinas}
            cursoSigla={cursoAtivo.sigla}
            cursoNome={nomeCursoAbreviado(cursoAtivo.nome)}
            semestreRotulo={ativo ? `${ativo.ano}/${ativo.numero}` : null}
          />
        </section>
      </main>
      <RodapeFacSessao />
    </>
  );
}
