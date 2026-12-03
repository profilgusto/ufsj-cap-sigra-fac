import { ehUuid } from "@/lib/uuid";
import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { RodapeFacSessao } from "@/components/rodape-fac";
import { Topbar } from "@/components/topbar";
import { db, tables } from "@/db";
import { getUsuarioSessao, podeEditarCurso } from "@/lib/auth";
import { carregarInfoDisciplinas } from "@/lib/disciplinas-info";
import { listarCatalogoDisciplinas } from "@/lib/disciplinas-opcoes";
import { QuickInfoProvider } from "@/app/disciplinas/disciplinas-quick-info";
import { COR_STATUS, ROTULO_STATUS } from "@/lib/solicitacoes";
import { BotaoCopiar } from "../botao-copiar";
import { DetalheConteudo } from "../detalhe-conteudo";


export const metadata = { title: "Solicitação de inscrição" };

export const dynamic = "force-dynamic";

const fmtData = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

export default async function SolicitacaoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!ehUuid(id)) notFound();
  const usuario = await getUsuarioSessao();
  if (!usuario) redirect("/login");

  const [row] = await db
    .select({ solicitacao: tables.solicitacao, semestre: tables.semestre })
    .from(tables.solicitacao)
    .innerJoin(
      tables.semestre,
      eq(tables.solicitacao.semestreId, tables.semestre.id),
    )
    .where(eq(tables.solicitacao.id, id));
  if (!row) notFound();

  const { solicitacao: s, semestre: sem } = row;
  // Colegiado e coordenação de outro curso não enxergam a solicitação.
  if (!podeEditarCurso(usuario, sem.cursoId)) redirect("/inicio");

  const anexos = await db
    .select()
    .from(tables.solicitacaoAnexo)
    .where(eq(tables.solicitacaoAnexo.solicitacaoId, id))
    .orderBy(asc(tables.solicitacaoAnexo.tipo));

  const catalogoDisciplinas = await listarCatalogoDisciplinas(sem.cursoId);
  const infoDisciplinas = await carregarInfoDisciplinas(sem.cursoId);

  return (
    <>
      <main className="flex-1">
        <Topbar
          titulo={
            <span className="flex flex-wrap items-center gap-x-1.5">
              <span>FAC ·</span>
              <span className="truncate">{s.nomeCompleto}</span>
              <BotaoCopiar valor={s.nomeCompleto} rotulo="nome completo" />
              <span className="font-normal opacity-60">·</span>
              <span>{s.matricula}</span>
              <BotaoCopiar valor={s.matricula} rotulo="matrícula" />
              <span className="font-normal opacity-60">·</span>
              <span className="font-normal">{s.email}</span>
              <BotaoCopiar valor={s.email} rotulo="email" />
              <span className="font-normal opacity-60">·</span>
              <span className="font-normal opacity-90">
                {sem.ano}/{sem.numero}
              </span>
            </span>
          }
          subtitulo={
            <span className="flex flex-wrap items-center gap-x-1.5">
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-medium ${COR_STATUS[s.status]}`}
              >
                {ROTULO_STATUS[s.status]}
              </span>
              <span className="opacity-60">·</span>
              <span>Recebida em {fmtData.format(s.criadoEm)}</span>
              <span className="opacity-60">·</span>
              <span>{s.protocolo}</span>
            </span>
          }
          sobretitulo={
            <Link href="/inscricoes-periodicas" className="hover:underline">
              ← Solicitações
            </Link>
          }
        />

        <div className="mx-auto max-w-4xl space-y-6 px-6 py-8">
          <QuickInfoProvider
            conjuntos={infoDisciplinas.conjuntos}
            equivalentesPorId={infoDisciplinas.equivalentesPorId}
            voltarUrl={`/inscricoes-periodicas/${s.id}`}
            detalheSobreposto
          >
            <DetalheConteudo
              s={s}
              anexos={anexos}
              catalogoDisciplinas={catalogoDisciplinas}
            />
          </QuickInfoProvider>
        </div>
      </main>
      <RodapeFacSessao />
    </>
  );
}
