import Link from "next/link";
import { redirect } from "next/navigation";
import { RodapeFacSessao } from "@/components/rodape-fac";
import { Topbar } from "@/components/topbar";
import { getUsuarioSessao, temPapel } from "@/lib/auth";
import { listarTodosCursos } from "@/lib/cursos";
import { CursoCard, CursoForm } from "./curso-form";

export const dynamic = "force-dynamic";

export default async function CursosPage() {
  const sessao = await getUsuarioSessao();
  if (!sessao) redirect("/login");
  if (!temPapel(sessao.papel, "admin")) redirect("/inicio");

  const cursos = await listarTodosCursos();

  return (
    <>
      <main className="flex-1">
        <Topbar
          titulo="FAC · Cursos do CAP"
          subtitulo={
            <Link href="/inicio" className="hover:underline">
              ← Início
            </Link>
          }
        />
        <section className="mx-auto max-w-4xl space-y-6 px-6 py-8">
          <div className="space-y-3">
            {cursos.map((c) => (
              <CursoCard key={c.id} curso={c} />
            ))}
          </div>
          <div>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ufsj-gray">
              Cadastrar novo curso
            </h2>
            <CursoForm />
          </div>
        </section>
      </main>
      <RodapeFacSessao />
    </>
  );
}
