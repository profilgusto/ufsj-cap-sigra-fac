import Link from "next/link";
import { redirect } from "next/navigation";
import { SeletorCurso } from "@/components/seletor-curso";
import { RodapeFacSessao } from "@/components/rodape-fac";
import { Topbar } from "@/components/topbar";
import { classesBotao } from "@/components/botao";
import { desc } from "drizzle-orm";
import { db, tables } from "@/db";
import { getUsuarioSessao, temPapel } from "@/lib/auth";
import {
  listarCursos,
  listarTodosCursos,
  resolverCursoAtivo,
} from "@/lib/cursos";
import { semestresDoCurso } from "@/lib/semestre";
import { TabelaCursos } from "./tabela-cursos";
import { TabelaPpcPorPeriodo } from "./tabela-ppc-por-periodo";
import {
  AcoesGraduacao,
  BarraEdicaoGraduacao,
  ModoGraduacaoProvider,
} from "./graduacao-acoes";
import { ativarSemestre, criarSemestre } from "./semestres-actions";

export const dynamic = "force-dynamic";

export default async function GraduacaoPage({
  searchParams,
}: {
  searchParams: Promise<{ curso?: string }>;
}) {
  const { curso: cursoParam } = await searchParams;
  const usuario = await getUsuarioSessao();
  if (!usuario) redirect("/login");
  if (!temPapel(usuario.papel, "admin")) redirect("/inicio");

  const todosCursos = await listarTodosCursos();
  const cursosAtivos = await listarCursos();
  const cursoAtivo = await resolverCursoAtivo(cursoParam, usuario);
  const semestres = await semestresDoCurso(cursoAtivo.id);
  const anosPpc = await db
    .select({ cursoId: tables.ppc.cursoId, ano: tables.ppc.ano })
    .from(tables.ppc)
    .orderBy(desc(tables.ppc.ano));
  const cursosComPpc = todosCursos.map((c) => ({
    ...c,
    ppcs: anosPpc.filter((p) => p.cursoId === c.id).map((p) => p.ano),
  }));
  const ppcsPorCurso = await db
    .select()
    .from(tables.ppc)
    .orderBy(desc(tables.ppc.ano));
  const cursosPpcPorPeriodo = todosCursos.map((c) => ({
    id: c.id,
    nome: c.nome,
    periodos: c.periodos,
    ppcs: ppcsPorCurso
      .filter((p) => p.cursoId === c.id)
      .map((p) => ({
        ano: p.ano,
        vigenteDe: p.vigenteDe,
        vigenteAte: p.vigenteAte,
      })),
  }));
  const anoAtual = new Date().getFullYear();

  return (
    <ModoGraduacaoProvider>
      <main className="flex-1">
        <Topbar
          titulo="FAC · Gerenciar graduação"
          subtitulo={
            <Link href="/inicio" className="hover:underline">
              ← Início
            </Link>
          }
          acoes={<AcoesGraduacao podeEditar />}
        />
        <BarraEdicaoGraduacao podeEditar />

        <section className="mx-auto max-w-5xl space-y-10 px-6 py-8">
          <div className="space-y-4 rounded-lg border border-ufsj-gray/30 p-5">
            <h2 className="text-lg font-semibold">Cursos do CAP</h2>
            <TabelaCursos cursos={cursosComPpc} />
          </div>

          <div className="space-y-4 rounded-lg border border-ufsj-gray/30 p-5">
            <h2 className="text-lg font-semibold">PPC por período</h2>
            <TabelaPpcPorPeriodo cursos={cursosPpcPorPeriodo} />
          </div>

          <div className="space-y-4 rounded-lg border border-ufsj-gray/30 p-5">
            <h2 className="text-lg font-semibold">Semestres letivos</h2>
            <p className="text-sm text-ufsj-gray">
              Crie os semestres do curso e marque o vigente. As páginas por
              semestre (Ofertas, Planos de Ensino e Inscrição Periódica) abrem
              no vigente, mas permitem consultar qualquer um.
            </p>

            <SeletorCurso
              cursos={cursosAtivos.map((c) => ({
                sigla: c.sigla,
                nome: c.nome,
              }))}
              siglaAtiva={cursoAtivo.sigla}
            />

            <form
              action={criarSemestre}
              className="flex flex-wrap items-center gap-3 rounded-lg border border-ufsj-gray/30 bg-card p-4 shadow-sm"
            >
              <input type="hidden" name="cursoId" value={cursoAtivo.id} />
              <input
                name="ano"
                type="number"
                defaultValue={anoAtual}
                min={2010}
                max={2100}
                required
                className="w-28 rounded border border-ufsj-gray/40 px-3 py-2"
              />
              <select
                name="numero"
                required
                className="rounded border border-ufsj-gray/40 px-3 py-2"
              >
                <option value="1">1º semestre</option>
                <option value="2">2º semestre</option>
              </select>
              <button type="submit" className={classesBotao({ tamanho: "lg" })}>
                Criar semestre
              </button>
            </form>

            <ul className="divide-y divide-ufsj-gray/15 rounded-lg border border-ufsj-gray/30 bg-card shadow-sm">
              {semestres.map((s) => (
                <li
                  key={s.id}
                  className="flex items-center justify-between px-4 py-3"
                >
                  <p className="font-medium">
                    {s.ano}/{s.numero}
                    {s.ativo && (
                      <span className="ml-3 rounded-full bg-green-100 px-3 py-0.5 text-xs font-medium text-green-800">
                        vigente
                      </span>
                    )}
                  </p>
                  {!s.ativo && (
                    <form action={ativarSemestre.bind(null, s.id)}>
                      <button
                        type="submit"
                        className={classesBotao({ tamanho: "xs" })}
                      >
                        definir como vigente
                      </button>
                    </form>
                  )}
                </li>
              ))}
              {semestres.length === 0 && (
                <li className="px-4 py-6 text-center text-ufsj-gray">
                  Nenhum semestre criado para {cursoAtivo.nome}. Crie os
                  semestres acima e marque o vigente.
                </li>
              )}
            </ul>
          </div>
        </section>
      </main>
      <RodapeFacSessao />
    </ModoGraduacaoProvider>
  );
}
