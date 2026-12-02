import Link from "next/link";
import { notFound } from "next/navigation";
import { Topbar } from "@/components/topbar";
import { asc, eq, or } from "drizzle-orm";
import { db, tables } from "@/db";
import { atualizarDisciplina, setRevisado } from "../../actions";
import { ConferirPainel } from "./conferir-painel";
import { LeitorPpc } from "./leitor-ppc";
import { comBasePath } from "@/lib/base-path";
import { EdicaoProvider, EditarBotao } from "./conferir-edicao";
import { classesBotao } from "@/components/botao";

export const dynamic = "force-dynamic";

/** Arquivo do PPC servido de web/public/ppc/. */
function arquivoPpc(ano: number): string {
  return ano === 2010 ? "/ppc/ppc_2010.pdf" : "/ppc/ppc_2023.pdf";
}

export default async function ConferirPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [row] = await db
    .select({ disciplina: tables.disciplina, ppc: tables.ppc })
    .from(tables.disciplina)
    .innerJoin(tables.ppc, eq(tables.disciplina.ppcId, tables.ppc.id))
    .where(eq(tables.disciplina.id, id));
  if (!row) notFound();
  const { disciplina: d, ppc } = row;

  // navegação sequencial dentro do mesmo PPC (ordem de página do PDF)
  const todas = await db
    .select({
      id: tables.disciplina.id,
      nome: tables.disciplina.componenteCurricular,
      pagina: tables.disciplina.paginaPpc,
      revisado: tables.disciplina.revisado,
    })
    .from(tables.disciplina)
    .where(eq(tables.disciplina.ppcId, d.ppcId))
    .orderBy(asc(tables.disciplina.paginaPpc), asc(tables.disciplina.componenteCurricular));

  const idx = todas.findIndex((t) => t.id === d.id);
  const anterior = idx > 0 ? todas[idx - 1] : null;
  const proxima = idx < todas.length - 1 ? todas[idx + 1] : null;
  const pendentes = todas.filter((t) => !t.revisado).length;

  // Dados para o modo de edição do painel (mesmas fontes da tela de cadastro).
  const [ppcs, unidadesDisc, unidadesProf, nomesRows] = await Promise.all([
    db.select().from(tables.ppc).orderBy(asc(tables.ppc.ano)),
    db.selectDistinct({ v: tables.disciplina.unidadeAcademica }).from(tables.disciplina),
    db.selectDistinct({ v: tables.professor.departamento }).from(tables.professor),
    db
      .selectDistinct({ v: tables.disciplina.componenteCurricular })
      .from(tables.disciplina)
      .orderBy(asc(tables.disciplina.componenteCurricular)),
  ]);
  const unidades = [...new Set([...unidadesDisc, ...unidadesProf].map((r) => r.v))]
    .filter((v) => v && v !== "–")
    .sort((a, b) => a.localeCompare(b, "pt-BR"));
  const disciplinasNomes = nomesRows.map((r) => r.v);

  // Candidatas a equivalente (todos os PPCs) e ids já equivalentes a esta.
  const [equivalenciaOpcoes, paresAtuais] = await Promise.all([
    db
      .select({
        id: tables.disciplina.id,
        nome: tables.disciplina.componenteCurricular,
        ppcId: tables.disciplina.ppcId,
      })
      .from(tables.disciplina)
      .orderBy(asc(tables.disciplina.componenteCurricular)),
    db
      .select()
      .from(tables.disciplinaEquivalencia)
      .where(
        or(
          eq(tables.disciplinaEquivalencia.disciplinaAId, d.id),
          eq(tables.disciplinaEquivalencia.disciplinaBId, d.id),
        ),
      ),
  ]);
  const equivalentes = paresAtuais.map((p) =>
    p.disciplinaAId === d.id ? p.disciplinaBId : p.disciplinaAId,
  );

  const marcarRevisado = setRevisado.bind(null, d.id, !d.revisado);
  const atualizar = atualizarDisciplina.bind(
    null,
    d.id,
    `/disciplinas/${d.id}/conferir`,
  );

  return (
    <main className="flex h-screen flex-col">
      <EdicaoProvider>
      <Topbar
        titulo="FAC · Conferir disciplina"
        subtitulo={
          <Link href="/disciplinas" className="hover:underline">
            ← Disciplinas
          </Link>
        }
      />

      {/* Controles da revisão, fora da topbar (que segue o padrão das subpáginas) */}
      <div className="border-b border-ufsj-gray/30 bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-6 py-3">
          <div className="min-w-0 leading-tight">
            <div className="truncate text-lg font-bold text-ink">
              Conferência · {d.componenteCurricular}
            </div>
            <div className="text-sm text-ufsj-gray">
              PPC {ppc.ano} · pág. {d.paginaPpc ?? "?"} · {pendentes} pendentes
            </div>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-3">
            <EditarBotao />
            {anterior && (
              <Link
                href={`/disciplinas/${anterior.id}/conferir`}
                className={classesBotao({ tamanho: "xs", tom: "info-hover" })}
                title={anterior.nome}
              >
                ← anterior
              </Link>
            )}
            <form action={marcarRevisado}>
              <button
                type="submit"
                className={classesBotao({
                  tamanho: "xs",
                  tom: d.revisado ? "confirmar" : "confirmar-hover",
                })}
              >
                {d.revisado ? "revisada ✓ (desfazer)" : "marcar como revisada"}
              </button>
            </form>
            {proxima && (
              <Link
                href={`/disciplinas/${proxima.id}/conferir`}
                className={classesBotao({ tamanho: "xs", tom: "info-hover" })}
                title={proxima.nome}
              >
                próxima →
              </Link>
            )}
          </div>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-2">
        {/* Esquerda: página original do PPC */}
        <LeitorPpc
          url={comBasePath(arquivoPpc(ppc.ano))}
          pagina={d.paginaPpc ?? 1}
          titulo={`PPC ${ppc.ano} — página ${d.paginaPpc ?? ""}`}
        />

        {/* Direita: conteúdo extraído (visão ou edição) */}
        <ConferirPainel
          d={d}
          ppcs={ppcs}
          unidades={unidades}
          disciplinasNomes={disciplinasNomes}
          equivalenciaOpcoes={equivalenciaOpcoes}
          equivalentes={equivalentes}
          onSubmit={atualizar}
        />
      </div>
      </EdicaoProvider>
    </main>
  );
}
