import Link from "next/link";
import { redirect } from "next/navigation";
import { PainelEdicao } from "@/components/painel-edicao";
import { gradeEfetiva } from "@/lib/ppc-grade-db";
import { RodapeFacSessao } from "@/components/rodape-fac";
import { Topbar } from "@/components/topbar";
import { desc } from "drizzle-orm";
import { db, tables } from "@/db";
import { getUsuarioSessao, temPapel } from "@/lib/auth";
import {
  listarTodosCursos,
  sincronizarCoordenadores,
} from "@/lib/cursos";
import { chaveVigente, proximoSemestre, sincronizarSemestres } from "@/lib/semestre";
import { TabelaCursos } from "./tabela-cursos";
import { TabelaPpcPorPeriodo } from "./tabela-ppc-por-periodo";
import { BarraCursos, BarraSemestres, ListaSemestres } from "./graduacao-acoes";


export const metadata = { title: "Gerenciar graduação" };

export const dynamic = "force-dynamic";

export default async function GraduacaoPage({
  searchParams,
}: {
  searchParams: Promise<{ semestre?: string }>;
}) {
  const { semestre: semestreParam } = await searchParams;
  const usuario = await getUsuarioSessao();
  if (!usuario) redirect("/login");
  // Admin e SIGRA gerem a graduação (cursos, semestres letivos, PPC por período).
  if (!temPapel(usuario.papel, "sigra")) redirect("/inicio");

  // Garante o(a) coordenador(a) de cada curso em dia com os usuários de coordenação.
  await sincronizarCoordenadores();
  // Semestres letivos valem para todos os cursos: completa o que faltar em algum.
  await sincronizarSemestres();
  const todosCursos = await listarTodosCursos();
  const anosPpc = await db
    .select({ cursoId: tables.ppc.cursoId, ano: tables.ppc.ano, arquivoPdf: tables.ppc.arquivoPdf })
    .from(tables.ppc)
    .orderBy(desc(tables.ppc.ano));
  const cursosComPpc = todosCursos.map((c) => ({
    ...c,
    ppcs: anosPpc.filter((p) => p.cursoId === c.id).map((p) => p.ano),
    ppcArquivos: Object.fromEntries(
      anosPpc
        .filter((p) => p.cursoId === c.id && p.arquivoPdf)
        .map((p) => [p.ano, p.arquivoPdf as string]),
    ),
  }));
  const ppcsPorCurso = await db
    .select()
    .from(tables.ppc)
    .orderBy(desc(tables.ppc.ano));
  // Semestres letivos de todos os cursos, para o seletor da grade: um valor
  // (ano-número) por semestre existente em algum curso.
  const todosSemestres = await db.select().from(tables.semestre);
  const chaveDe = (x: { ano: number; numero: number }) => `${x.ano}-${x.numero}`;
  const opcoesSemestre = [
    ...new Map(todosSemestres.map((x) => [chaveDe(x), x])).values(),
  ].sort((a, b) => b.ano - a.ano || b.numero - a.numero);
  // Vigente do CAP (ativo na maioria dos cursos, normalmente em todos).
  const chaveVig = chaveVigente(todosSemestres);
  const vigentes = opcoesSemestre.filter((o) => chaveDe(o) === chaveVig);
  const semestreSel =
    opcoesSemestre.find((o) => chaveDe(o) === semestreParam) ??
    vigentes[0] ??
    opcoesSemestre[0] ??
    null;

  const cursosPpcPorPeriodo = await Promise.all(
    todosCursos.map(async (c) => {
      const sem = semestreSel
        ? todosSemestres.find(
            (x) => x.cursoId === c.id && chaveDe(x) === chaveDe(semestreSel),
          )
        : undefined;
      const grade = sem ? await gradeEfetiva(c.id, sem.id) : null;
      return {
        id: c.id,
        nome: c.nome,
        periodos: c.periodos,
        semestreId: sem?.id ?? null,
        anos: grade?.anos ?? [],
        origem: grade?.fonte === "herdada" ? grade.origem : null,
        ppcs: ppcsPorCurso.filter((p) => p.cursoId === c.id).map((p) => p.ano),
      };
    }),
  );
  const proximo = proximoSemestre(todosSemestres, new Date().getFullYear());

  return (
    <>
      <main className="flex-1">
        <Topbar
          titulo="FAC - Gerenciar graduação"
          subtitulo={
            <Link href="/inicio" className="hover:underline">
              ← Início
            </Link>
          }
        />

        <section className="mx-auto max-w-5xl space-y-10 px-6 py-8">
          <PainelEdicao titulo="Cursos do CAP" barra={<BarraCursos />}>
            <TabelaCursos cursos={cursosComPpc} />
          </PainelEdicao>

          <PainelEdicao
            titulo="Semestres letivos"
            barra={
              <BarraSemestres
                proximo={proximo}
                podeApagar={temPapel(usuario.papel, "admin")}
              />
            }
          >
            <p className="text-sm text-ufsj-gray">
              Os semestres letivos valem para todos os cursos do CAP, e o
              vigente é o mesmo para todos. As páginas por semestre (Ofertas,
              Planos de Ensino e Inscrição Periódica) abrem no vigente, mas
              permitem consultar qualquer um.
            </p>
            <ListaSemestres
              semestres={opcoesSemestre.map((o) => ({
                ano: o.ano,
                numero: o.numero,
                vigente: chaveDe(o) === chaveVig,
              }))}
            />
          </PainelEdicao>

          <PainelEdicao
            titulo="PPC por período"
            descricao="Cada chip é o PPC vigente num trecho de períodos do semestre selecionado, e define quais disciplinas obrigatórias são ofertadas em cada período. Arraste a borda direita de um chip para fazê-lo avançar (ou recuar) sobre os períodos seguintes; a borda esquerda do primeiro chip cria um novo trecho com outro PPC do curso. Clique em qualquer ponto do chip (fora das bordas) para trocar o PPC do trecho inteiro. As alterações só valem depois de Salvar."
          >
            <TabelaPpcPorPeriodo
              cursos={cursosPpcPorPeriodo}
              seletor={
                semestreSel
                  ? {
                      semestres: opcoesSemestre.map((o) => ({
                        valor: chaveDe(o),
                        rotulo: `${o.ano}/${o.numero}`,
                        vigente: vigentes.some((v) => chaveDe(v) === chaveDe(o)),
                      })),
                      valorAtivo: chaveDe(semestreSel),
                      rotulo: `${semestreSel.ano}/${semestreSel.numero}`,
                    }
                  : null
              }
            />
          </PainelEdicao>
        </section>
      </main>
      <RodapeFacSessao />
    </>
  );
}
