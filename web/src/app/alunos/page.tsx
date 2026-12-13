import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { SeletorCurso } from "@/components/seletor-curso";
import { RodapeFacSessao } from "@/components/rodape-fac";
import { Topbar } from "@/components/topbar";
import { db, tables } from "@/db";
import {
  getUsuarioSessao,
  podeEditarCurso,
  podeVerAlunos,
  temAcessoTodosCursos,
} from "@/lib/auth";
import {
  listarCursos,
  nomeCursoAbreviado,
  resolverCursoAtivo,
} from "@/lib/cursos";
import {
  AcoesAlunos,
  BannerResultadoSync,
  BarraEdicaoAlunos,
  SyncAlunosProvider,
} from "./alunos-acoes";
import { TabelaAlunos } from "./tabela-alunos";


export const metadata = { title: "Alunos" };

export const dynamic = "force-dynamic";

export default async function AlunosPage({
  searchParams,
}: {
  searchParams: Promise<{ curso?: string }>;
}) {
  const { curso: cursoParam } = await searchParams;
  const usuario = await getUsuarioSessao();
  if (!usuario) redirect("/login");
  // Dados pessoais de discentes: o colegiado não os vê.
  if (!podeVerAlunos(usuario)) redirect("/inicio");

  const cursos = await listarCursos();
  // Coordenação e colegiado ficam presos ao próprio curso (o `?curso=` é
  // ignorado em `resolverCursoAtivo`); admin e SIGRA escolhem.
  const travadoNoProprio = !temAcessoTodosCursos(usuario);
  const cursoAtivo = await resolverCursoAtivo(cursoParam, usuario);

  const podeEditar = podeEditarCurso(usuario, cursoAtivo.id);
  const alunos = await db
    .select()
    .from(tables.aluno)
    .where(eq(tables.aluno.cursoId, cursoAtivo.id))
    .orderBy(asc(tables.aluno.nome));

  return (
    <SyncAlunosProvider cursoId={cursoAtivo.id}>
      <main className="flex-1">
        <Topbar
          titulo="FAC · Alunos"
          subtitulo={
            <Link href="/inicio" className="hover:underline">
              ← Início
            </Link>
          }
          acoes={<AcoesAlunos podeEditar={podeEditar} />}
        />
        <BarraEdicaoAlunos podeEditar={podeEditar} />
        <BannerResultadoSync />

        <section className="mx-auto max-w-6xl space-y-4 px-6 py-8">
          <TabelaAlunos
            alunos={alunos}
            cursoNome={nomeCursoAbreviado(cursoAtivo.nome)}
            seletorCurso={
              !travadoNoProprio && (
                <SeletorCurso
                  cursos={cursos.map((c) => ({ sigla: c.sigla, nome: c.nome }))}
                  siglaAtiva={cursoAtivo.sigla}
                />
              )
            }
          />
        </section>
      </main>
      <RodapeFacSessao />
    </SyncAlunosProvider>
  );
}
