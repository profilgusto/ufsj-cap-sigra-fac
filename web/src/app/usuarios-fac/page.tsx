import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";
import { RodapeFacSessao } from "@/components/rodape-fac";
import { Topbar } from "@/components/topbar";
import { db, tables } from "@/db";
import { getUsuarioSessao, temPapel } from "@/lib/auth";
import { listarCursos } from "@/lib/cursos";
import {
  AcoesUsuarios,
  BarraEdicaoUsuarios,
  CadastroUsuarioProvider,
} from "./usuarios-cadastro";
import { SolicitacoesCadastro } from "./solicitacoes-cadastro";
import { TabelaUsuarios } from "./tabela-usuarios";


export const metadata = { title: "Usuários do FAC" };

export const dynamic = "force-dynamic";

export default async function UsuariosPage() {
  const sessao = await getUsuarioSessao();
  if (!sessao) redirect("/login");
  if (!temPapel(sessao.papel, "admin")) redirect("/inicio");

  const [usuarios, cursos, pedidos] = await Promise.all([
    db.select().from(tables.usuario).orderBy(asc(tables.usuario.nome)),
    listarCursos(),
    db
      .select()
      .from(tables.solicitacaoCadastro)
      .where(eq(tables.solicitacaoCadastro.status, "pendente"))
      .orderBy(asc(tables.solicitacaoCadastro.criadoEm)),
  ]);
  const cursosOpcoes = cursos.map((c) => ({ id: c.id, nome: c.nome }));

  return (
    <CadastroUsuarioProvider>
      <main className="flex-1">
        <Topbar
          titulo="FAC - Usuários"
          subtitulo={
            <Link href="/inicio" className="hover:underline">
              ← Início
            </Link>
          }
          acoes={<AcoesUsuarios />}
        />
        <BarraEdicaoUsuarios cursos={cursosOpcoes} />

        <section className="mx-auto max-w-6xl space-y-4 px-6 py-8">
          <TabelaUsuarios
            usuarios={usuarios.map((u) => ({
              id: u.id,
              nome: u.nome,
              email: u.email,
              papel: u.papel,
              cursoId: u.cursoId,
              ativo: u.ativo,
            }))}
            cursos={cursosOpcoes}
            meuId={sessao.id}
          />
          <SolicitacoesCadastro
            solicitacoes={pedidos.map((p) => ({
              id: p.id,
              nome: p.nome,
              email: p.email,
              curso: p.cursoId
                ? (cursosOpcoes.find((c) => c.id === p.cursoId)?.nome ??
                  "curso inativo")
                : null,
              papel: p.papel,
              criadoEm: p.criadoEm.toISOString(),
            }))}
          />
        </section>
      </main>
      <RodapeFacSessao />
    </CadastroUsuarioProvider>
  );
}
