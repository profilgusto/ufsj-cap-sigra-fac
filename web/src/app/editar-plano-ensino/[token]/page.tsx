import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db, tables } from "@/db";
import { Topbar } from "@/components/topbar";
import { competenciasDoPpc, cursoUsaCompetencias } from "@/lib/competencias";
import { comBasePath } from "@/lib/base-path";
import { maiusculasPrimeiro } from "@/lib/texto";
import { verificarTokenEdicao } from "@/lib/token";
import { Bibliografia } from "@/components/bibliografia";
import { ofertasDoDocente, sufixoTurmaOferta } from "@/lib/oferta";
import { planoFinalizado } from "@/lib/plano-status";
import { ProvedorAlteracoes } from "./alteracoes";
import { EditorPlano } from "./editor-plano";
import { formatarCarimbo } from "@/lib/carimbo";


export const metadata = { title: "Plano de ensino" };

export const dynamic = "force-dynamic";

/**
 * O campo Competências e Habilidades agora só aceita competências escolhidas
 * na lista do PPC (cards, marcados com `data-competencia`). O que o professor
 * escreveu à mão antes fica intacto no banco e no histórico dos envios; mas,
 * sempre que o editor está aberto (rascunho ainda não enviado ou plano devolvido
 * para revisão), o campo reabre vazio para ele escolher da lista. O texto
 * antigo só é trocado no banco quando ele salvar ou reenviar.
 */
function competenciasParaEditor(html: string | null): string {
  const atual = html ?? "";
  const textoManual =
    atual.replace(/<[^>]*>/g, "").trim().length > 0 &&
    !atual.includes("data-competencia");
  return textoManual ? "" : atual;
}

export default async function EditarPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  const auth = await verificarTokenEdicao(token);
  if (!auth) notFound();
  const { ofertaId, professorId } = auth;

  const [row] = await db
    .select({
      oferta: tables.oferta,
      disciplina: tables.disciplina,
      semestre: tables.semestre,
      curso: tables.curso,
    })
    .from(tables.oferta)
    .innerJoin(tables.disciplina, eq(tables.oferta.disciplinaId, tables.disciplina.id))
    .innerJoin(tables.semestre, eq(tables.oferta.semestreId, tables.semestre.id))
    .innerJoin(tables.curso, eq(tables.semestre.cursoId, tables.curso.id))
    .where(eq(tables.oferta.id, ofertaId));
  if (!row) notFound();

  const docentes = await db
    .select({ nome: tables.professor.nome })
    .from(tables.ofertaProfessor)
    .innerJoin(
      tables.professor,
      eq(tables.ofertaProfessor.professorId, tables.professor.id),
    )
    .where(eq(tables.ofertaProfessor.ofertaId, ofertaId))
    .orderBy(asc(tables.professor.nome));

  // Tutorial: agora rastreado pelo docente que abriu o link (o token identifica
  // o professor). Só mostra se ESTE docente ainda não o viu.
  const [prof] = await db
    .select({ tutorialVistoEm: tables.professor.tutorialEditorVistoEm })
    .from(tables.professor)
    .where(eq(tables.professor.id, professorId));

  const { disciplina: d, semestre: s, oferta: o, curso: c } = row;
  const turma = await sufixoTurmaOferta(ofertaId);
  const bloqueado =
    o.status === "aguardando_revisao" || planoFinalizado(o.status);
  const mostrarTutorial = !bloqueado && !prof?.tutorialVistoEm;

  // Formatados no servidor, no fuso de Brasília: os carimbos são renderizados
  // no cliente e o fuso do navegador do docente não deve mudá-los.
  const rascunhoSalvoEm = o.rascunhoSalvoEm
    ? formatarCarimbo(o.rascunhoSalvoEm)
    : null;
  const enviadoEm = o.submetidoEm ? formatarCarimbo(o.submetidoEm) : null;

  // O seletor navega pelo link ativo de cada oferta do docente; para a que está
  // aberta, mantém o token desta URL (pode não ser o mais recente emitido).
  const disciplinasDoDocente = (
    await ofertasDoDocente(professorId, o.semestreId)
  ).map((of) => (of.ofertaId === ofertaId ? { ...of, token } : of));

  return (
    <main className="flex-1">
      <Topbar
        titulo={`FAC - Planos de Ensino - ${s.ano}/${s.numero}`}
        subtitulo={<h2>{c.nomeCoordenadoria}</h2>}
        logoHref="/"
        semMenuUsuario
        feedbackTokenEdicao={token}
      />

      <ProvedorAlteracoes>
        <EditorPlano
          token={token}
          previewHref={comBasePath(`/editar-plano-ensino/${token}/preview`)}
          status={o.status}
          bloqueado={bloqueado}
          rascunhoSalvoEm={rascunhoSalvoEm}
          enviadoEm={enviadoEm}
          parecerRevisao={o.parecerRevisao}
          disciplinas={disciplinasDoDocente}
          competenciasPpc={competenciasDoPpc(c.sigla, d.curriculo)}
          ofertaAtual={ofertaId}
          docentes={docentes.map((doc) => doc.nome)}
          mostrarTutorial={mostrarTutorial}
          bibliografia={
            <section className="rounded-lg border border-ufsj-gray/30 bg-card shadow-sm">
              <div className="space-y-8 px-5 py-5 text-sm">
                <section>
                  <h3 className="mb-2 border-b border-ufsj-gray/30 pb-1 font-bold uppercase">
                    Bibliografia Básica
                  </h3>
                  <Bibliografia refs={d.bibliografiaBasica} />
                </section>
                <section>
                  <h3 className="mb-2 border-b border-ufsj-gray/30 pb-1 font-bold uppercase">
                    Bibliografia Complementar
                  </h3>
                  <Bibliografia refs={d.bibliografiaComplementar} />
                </section>
              </div>
            </section>
          }
          inicial={{
            ...(cursoUsaCompetencias(c.sigla, d)
              ? {
                  competenciasHabilidades: competenciasParaEditor(
                    o.competenciasHabilidades,
                  ),
                }
              : {}),
            conteudoProgramatico: o.conteudoProgramatico ?? "",
            metodologiaEnsino: o.metodologiaEnsino ?? "",
            controleFreqAvaliacao: o.controleFreqAvaliacao ?? "",
          }}
        >
          <div data-tour="ementa">
            <h1 className="text-center text-2xl font-bold tracking-tight">
              {maiusculasPrimeiro(c.nome)}
            </h1>
            <p className="mt-1 text-center text-2xl font-bold tracking-tight">
              {d.componenteCurricular}
              {turma} &middot; PPC {d.curriculo}
            </p>
            <h2 className="mt-6 font-bold uppercase">Ementa da disciplina</h2>
            <section className="mt-2 rounded-lg border border-ufsj-gray/30 bg-card shadow-sm">
              <div className="space-y-8 px-5 py-5 text-sm">
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="flex flex-col rounded-lg border border-ufsj-gray/20 bg-ufsj-gray/5 px-3 py-2">
                  <dt className="text-center text-xs font-medium uppercase tracking-wide text-ufsj-gray">
                    Período
                  </dt>
                  <dd className="mt-0.5 flex flex-1 items-center justify-center text-center">{d.periodo}</dd>
                </div>
                <div className="flex flex-col rounded-lg border border-ufsj-gray/20 bg-ufsj-gray/5 px-3 py-2">
                  <dt className="text-center text-xs font-medium uppercase tracking-wide text-ufsj-gray">
                    Carga horária
                  </dt>
                  <dd className="mt-0.5 flex flex-1 items-center justify-center text-center">
                    {d.chTotal}h
                    <span className="ml-1 text-xs text-ufsj-gray">
                      ({d.chTeorica ?? "—"}T + {d.chPratica ?? "—"}P)
                    </span>
                  </dd>
                </div>
                <div className="flex flex-col rounded-lg border border-ufsj-gray/20 bg-ufsj-gray/5 px-3 py-2">
                  <dt className="text-center text-xs font-medium uppercase tracking-wide text-ufsj-gray">
                    Pré-requisito
                  </dt>
                  <dd className="mt-0.5 flex flex-1 items-center justify-center text-center">{d.preRequisito}</dd>
                </div>
                <div className="flex flex-col rounded-lg border border-ufsj-gray/20 bg-ufsj-gray/5 px-3 py-2">
                  <dt className="text-center text-xs font-medium uppercase tracking-wide text-ufsj-gray">
                    Correquisito
                  </dt>
                  <dd className="mt-0.5 flex flex-1 items-center justify-center text-center">{d.correquisito}</dd>
                </div>
              </dl>
              <section>
                <h3 className="mb-2 border-b border-ufsj-gray/30 pb-1 font-bold uppercase">
                  Ementa
                </h3>
                <p className="text-justify leading-relaxed">{d.ementa}</p>
              </section>
              <section>
                <h3 className="mb-2 border-b border-ufsj-gray/30 pb-1 font-bold uppercase">
                  Objetivos
                </h3>
                <p className="text-justify leading-relaxed">{d.objetivos}</p>
              </section>
              </div>
            </section>
          </div>
        </EditorPlano>
      </ProvedorAlteracoes>
    </main>
  );
}
