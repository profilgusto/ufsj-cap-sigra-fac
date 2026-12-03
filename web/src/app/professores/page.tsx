import Link from "next/link";
import { asc } from "drizzle-orm";
import { RodapeFacSessao } from "@/components/rodape-fac";
import { Topbar } from "@/components/topbar";
import { db, tables } from "@/db";
import { getUsuarioSessao, temAcessoTodosCursos, temPapel } from "@/lib/auth";
import {
  AcoesProfessores,
  CadastroProfessorProvider,
  BarraEdicaoProfessores,
} from "./professores-acoes";
import { TabelaProfessores } from "./tabela-professores";


export const metadata = { title: "Professores" };

export const dynamic = "force-dynamic";

export default async function ProfessoresPage() {
  const usuario = await getUsuarioSessao();

  // Professores não pertencem a um curso: cadastro (coordenação, SIGRA e
  // admin) e remoção (admin/SIGRA) são globais. O colegiado só lê.
  const podeGerirCadastro =
    usuario !== null && temPapel(usuario.papel, "coordenacao");
  const podeRemover = usuario !== null && temAcessoTodosCursos(usuario);

  const [professores, unidadesDisc, unidadesProf] = await Promise.all([
    db.select().from(tables.professor).orderBy(asc(tables.professor.nome)),
    db
      .selectDistinct({ v: tables.disciplina.unidadeAcademica })
      .from(tables.disciplina),
    db
      .selectDistinct({ v: tables.professor.departamento })
      .from(tables.professor),
  ]);

  // Departamentos já cadastrados, para a busca de seleção do formulário.
  const departamentos = [
    ...new Set([...unidadesDisc, ...unidadesProf].map((r) => r.v)),
  ]
    // "Campus Alto Paraopeba" aparece como unidade de disciplinas, mas não é
    // um departamento.
    .filter((v) => v && v !== "–" && !/^campus\b/i.test(v))
    .sort((a, b) => a.localeCompare(b, "pt-BR"));

  return (
    <CadastroProfessorProvider>
      <main className="flex-1">
        <Topbar
          titulo="FAC - Professores"
          subtitulo={
            <Link href="/inicio" className="hover:underline">
              ← Início
            </Link>
          }
          acoes={<AcoesProfessores podeEditar={podeGerirCadastro} />}
        />
        <BarraEdicaoProfessores
          podeEditar={podeGerirCadastro}
          podeApagar={podeRemover}
          departamentos={departamentos}
        />

        <section className="mx-auto max-w-6xl space-y-4 px-6 py-8">
          <TabelaProfessores
            professores={professores}
            departamentos={departamentos}
          />
        </section>
      </main>
      <RodapeFacSessao />
    </CadastroProfessorProvider>
  );
}
