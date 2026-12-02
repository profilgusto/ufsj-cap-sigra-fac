import Link from "next/link";
import { asc, desc, eq } from "drizzle-orm";
import { SeletorCurso } from "@/components/seletor-curso";
import { RodapeFacSessao } from "@/components/rodape-fac";
import { Topbar } from "@/components/topbar";
import { db, tables } from "@/db";
import { redirect } from "next/navigation";
import { getUsuarioSessao, temPapel } from "@/lib/auth";
import { listarCursos, resolverCursoAtivo } from "@/lib/cursos";
import { ativarSemestre, criarSemestre } from "./actions";
import { classesBotao } from "@/components/botao";

export const dynamic = "force-dynamic";

export default async function SemestresPage({
  searchParams,
}: {
  searchParams: Promise<{ curso?: string }>;
}) {
  const { curso: cursoParam } = await searchParams;
  const usuario = await getUsuarioSessao();
  if (!usuario) redirect("/login");
  if (!temPapel(usuario.papel, "admin")) redirect("/inicio");
  const cursos = await listarCursos();
  const cursoAtivo = await resolverCursoAtivo(cursoParam, usuario);
  const podeEditar = true;

  const semestres = await db
    .select()
    .from(tables.semestre)
    .where(eq(tables.semestre.cursoId, cursoAtivo.id))
    .orderBy(desc(tables.semestre.ano), asc(tables.semestre.numero));

  const anoAtual = new Date().getFullYear();

  return (
    <>
      <main className="flex-1">
        <Topbar
          titulo="FAC · Semestres letivos"
          subtitulo={
            <Link href="/inicio" className="hover:underline">
              ← Início
            </Link>
          }
        />

        <section className="mx-auto max-w-5xl space-y-6 px-6 py-8">
          <SeletorCurso
            cursos={cursos.map((c) => ({ sigla: c.sigla, nome: c.nome }))}
            siglaAtiva={cursoAtivo.sigla}
          />

          {podeEditar && (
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
          )}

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
                      ativo
                    </span>
                  )}
                </p>
                {!s.ativo && podeEditar && (
                  <form action={ativarSemestre.bind(null, s.id)}>
                    <button
                      type="submit"
                      className={classesBotao({ tamanho: "xs" })}
                    >
                      ativar
                    </button>
                  </form>
                )}
              </li>
            ))}
            {semestres.length === 0 && (
              <li className="px-4 py-6 text-center text-ufsj-gray">
                Nenhum semestre criado para {cursoAtivo.nome}.
                {podeEditar && " Crie o período letivo corrente acima."}
              </li>
            )}
          </ul>
        </section>
      </main>
      <RodapeFacSessao />
    </>
  );
}
