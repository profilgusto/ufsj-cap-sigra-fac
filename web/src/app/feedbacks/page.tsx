import Link from "next/link";
import { redirect } from "next/navigation";
import { desc } from "drizzle-orm";
import { RodapeFacSessao } from "@/components/rodape-fac";
import { Topbar } from "@/components/topbar";
import { db, tables } from "@/db";
import { getUsuarioSessao, ROTULO_PAPEL, temPapel } from "@/lib/auth";
import { TabelaFeedbacks } from "./tabela-feedbacks";


export const metadata = { title: "Feedbacks" };

export const dynamic = "force-dynamic";

const fmtData = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

export default async function FeedbacksPage() {
  const sessao = await getUsuarioSessao();
  if (!sessao) redirect("/login");
  if (!temPapel(sessao.papel, "admin")) redirect("/inicio");

  const linhas = await db
    .select()
    .from(tables.feedback)
    .orderBy(desc(tables.feedback.criadoEm))
    .limit(500);

  return (
    <>
      <main className="flex-1">
        <Topbar
          titulo="FAC - Feedbacks"
          subtitulo={
            <Link href="/inicio" className="hover:underline">
              ← Início
            </Link>
          }
        />

        <section className="mx-auto max-w-6xl px-6 py-8">
          <TabelaFeedbacks
            feedbacks={linhas.map((f) => ({
              id: f.id,
              quando: fmtData.format(f.criadoEm),
              mensagem: f.mensagem,
              status: f.status,
              nota: f.nota ?? "",
              usuario: f.usuarioNome,
              email: f.usuarioEmail,
              papel: ROTULO_PAPEL[f.usuarioPapel] ?? f.usuarioPapel,
              curso: f.cursoNome,
              pagina: f.pagina,
              contexto: f.contexto ?? {},
            }))}
          />
        </section>
      </main>
      <RodapeFacSessao />
    </>
  );
}
