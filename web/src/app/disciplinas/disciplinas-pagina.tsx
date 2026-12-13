import Link from "next/link";
import { CalendarioAcademico } from "../calendario-academico/calendario";
import { hojeBrasilia } from "@/lib/brasilia";
import { asc, eq, inArray } from "drizzle-orm";
import { LoginPopover } from "@/components/login-popover";
import { Rodape } from "@/components/rodape";
import { RodapeFac } from "@/components/rodape-fac";
import { SeletorCurso } from "@/components/seletor-curso";
import { Topbar } from "@/components/topbar";
import { db, tables } from "@/db";
import {
  getUsuarioSessao,
  podeApagarDisciplinas,
  apagaApenasOptativas,
  podeEditarCurso,
  temAcessoTodosCursos,
} from "@/lib/auth";
import {
  listarCursos,
  nomeCursoAbreviado,
  resolverCursoAtivo,
} from "@/lib/cursos";
import { DisciplinasLista } from "./disciplinas-lista";
import {
  BarraEdicaoDisciplinas,
  DisciplinasAcoes,
  ModoDisciplinasProvider,
} from "./disciplinas-acoes";
import {
  montarGruposEquivalencia,
  type ItemEquivalencia,
} from "./equivalencias";

export type DisciplinasSearchParams = {
  curso?: string;
  ppc?: string;
  visao?: string;
};

/**
 * Corpo compartilhado de `/disciplinas` (área logada, editável, abre na lista)
 * e de `/` (portal público, somente leitura, abre no mapa). No modo `publico`
 * nenhum controle de edição é montado, os detalhes abrem sobrepostos (a página
 * `/disciplinas/[id]` exige login) e os links permanecem em `/`.
 */
export async function DisciplinasPagina({
  searchParams,
  publico = false,
}: {
  searchParams: Promise<DisciplinasSearchParams>;
  publico?: boolean;
}) {
  const {
    curso: cursoParam,
    ppc: ppcParam,
    visao: visaoParam,
  } = await searchParams;
  const usuario = await getUsuarioSessao();
  const cursos = await listarCursos();
  // O portal público é aberto: qualquer curso, para qualquer visitante. Na área
  // logada, coordenação/colegiado ficam presos ao próprio curso (sem seletor).
  const cursoAtivo = await resolverCursoAtivo(cursoParam, usuario, {
    restringir: !publico,
  });
  const verSeletor =
    publico || (usuario !== null && temAcessoTodosCursos(usuario));
  const podeEditar =
    !publico && usuario !== null && podeEditarCurso(usuario, cursoAtivo.id);
  const podeApagar =
    !publico && usuario !== null && podeApagarDisciplinas(usuario, cursoAtivo.id);
  const apagarSoOptativas = usuario !== null && apagaApenasOptativas(usuario);
  const visaoPadrao = "mapa";
  const visao =
    visaoParam === "mapa" ||
    visaoParam === "equivalencias" ||
    visaoParam === "lista"
      ? visaoParam
      : visaoPadrao;

  const ppcs = await db
    .select()
    .from(tables.ppc)
    .where(eq(tables.ppc.cursoId, cursoAtivo.id))
    .orderBy(asc(tables.ppc.ano));

  const ppcAtivo =
    ppcs.find((p) => String(p.ano) === ppcParam) ?? ppcs.at(-1) ?? null;

  const disciplinas = ppcAtivo
    ? await db
        .select()
        .from(tables.disciplina)
        .where(eq(tables.disciplina.ppcId, ppcAtivo.id))
        .orderBy(asc(tables.disciplina.componenteCurricular))
    : [];

  // A tabela de equivalências (Tabela 2) é DERIVADA das referências cruzadas
  // gravadas em `disciplina_equivalencia`. Carregamos todas as disciplinas dos
  // PPCs DO CURSO e os pares para montá-la.
  const anoPorPpcId = new Map(ppcs.map((p) => [p.id, p.ano]));
  const ppcIds = ppcs.map((p) => p.id);
  const todas =
    ppcIds.length > 0
      ? await db
          .select()
          .from(tables.disciplina)
          .where(inArray(tables.disciplina.ppcId, ppcIds))
      : [];
  const idsDoCurso = new Set(todas.map((d) => d.id));
  const pares = (await db.select().from(tables.disciplinaEquivalencia)).filter(
    (p) => idsDoCurso.has(p.disciplinaAId) && idsDoCurso.has(p.disciplinaBId),
  );
  const disciplinaPorId = new Map(todas.map((d) => [d.id, d]));

  // id da disciplina → equivalentes (disciplinas concretas do outro currículo).
  const equivalentesPorId: Record<string, ItemEquivalencia[]> = {};
  const ligar = (de: string, para: string) => {
    const alvo = disciplinaPorId.get(para);
    if (!alvo) return;
    (equivalentesPorId[de] ??= []).push({
      id: alvo.id,
      nome: alvo.componenteCurricular,
      ch: alvo.chTotal,
    });
  };
  for (const p of pares) {
    ligar(p.disciplinaAId, p.disciplinaBId);
    ligar(p.disciplinaBId, p.disciplinaAId);
  }

  // Departamento das disciplinas de 2010 (que só registram o campus): inferido a
  // partir da unidade acadêmica das equivalentes de 2023.
  const departamentoPorId: Record<string, string> = {};
  for (const d of todas) {
    if (anoPorPpcId.get(d.ppcId) !== 2010) continue;
    const deps = new Set<string>();
    for (const e of equivalentesPorId[d.id] ?? []) {
      const dep = disciplinaPorId.get(e.id)?.unidadeAcademica;
      if (dep && dep !== "–") deps.add(dep);
    }
    if (deps.size > 0) departamentoPorId[d.id] = [...deps].join(", ");
  }

  // A visão de equivalências cruza o PPC mais antigo com o mais novo do curso
  // (ex.: 2010 ↔ 2024, 2018 ↔ 2023). Com um único PPC não há o que cruzar.
  const anoAntigo = ppcs.length >= 2 ? ppcs[0].ano : null;
  const anoNovo = ppcs.length >= 2 ? ppcs[ppcs.length - 1].ano : null;

  // Grupos (componentes conexos) que alimentam a visão de equivalências.
  const gruposEquivalencia = montarGruposEquivalencia(
    todas
      .filter((d) => {
        const a = anoPorPpcId.get(d.ppcId);
        return a === anoAntigo || a === anoNovo;
      })
      .map((d) => ({
        id: d.id,
        nome: d.componenteCurricular,
        ch: d.chTotal,
        ano: anoPorPpcId.get(d.ppcId)!,
        periodo: d.periodo,
      })),
    pares,
    anoAntigo ?? 0,
  );

  // Disciplinas completas de cada PPC, para a caixa de informações rápidas e o
  // editor inline na visão de equivalências (que cruza os dois currículos).
  const paraInfo = (d: (typeof todas)[number]) => ({
    id: d.id,
    componenteCurricular: d.componenteCurricular,
    periodo: d.periodo,
    chTotal: d.chTotal,
    chTeorica: d.chTeorica,
    chPratica: d.chPratica,
    unidadeAcademica: d.unidadeAcademica,
    natureza: d.natureza,
    preRequisito: d.preRequisito,
    correquisito: d.correquisito,
  });
  const disciplinasEquivAntigo: ReturnType<typeof paraInfo>[] = [];
  const disciplinasEquivNovo: ReturnType<typeof paraInfo>[] = [];
  for (const d of todas) {
    const ano = anoPorPpcId.get(d.ppcId);
    if (ano === undefined) continue;
    if (ano === anoAntigo) disciplinasEquivAntigo.push(paraInfo(d));
    else if (ano === anoNovo) disciplinasEquivNovo.push(paraInfo(d));
  }

  const seletor = verSeletor ? (
    <SeletorCurso
      cursos={cursos.map((c) => ({ sigla: c.sigla, nome: c.nome }))}
      siglaAtiva={cursoAtivo.sigla}
    />
  ) : null;
  const conteudo = (
    <>
      <DisciplinasLista
        seletorCurso={seletor}
        tituloCard={
          publico ? (
            <h2 className="text-lg font-bold">
              Disciplinas dos cursos de acordo com o PPC
            </h2>
          ) : undefined
        }
        ppcs={ppcs.map((p) => ({ id: p.id, ano: p.ano }))}
        ppcAtivoId={ppcAtivo?.id ?? null}
        visao={visao}
        visaoPadrao={visaoPadrao}
        rota={publico ? "/" : "/disciplinas"}
        somenteLeitura={publico}
        apagarSoOptativas={apagarSoOptativas}
        cursoSigla={cursoAtivo.sigla}
        cursoNome={nomeCursoAbreviado(cursoAtivo.nome)}
        equivalentesPorId={equivalentesPorId}
        departamentoPorId={departamentoPorId}
        gruposEquivalencia={gruposEquivalencia}
        disciplinasEquivAntigo={disciplinasEquivAntigo}
        disciplinasEquivNovo={disciplinasEquivNovo}
        anoAntigo={anoAntigo}
        anoNovo={anoNovo}
        disciplinas={disciplinas.map((d) => ({
          id: d.id,
          componenteCurricular: d.componenteCurricular,
          periodo: d.periodo,
          chTotal: d.chTotal,
          chTeorica: d.chTeorica,
          chPratica: d.chPratica,
          unidadeAcademica: d.unidadeAcademica,
          revisado: d.revisado,
          natureza: d.natureza,
          preRequisito: d.preRequisito,
          correquisito: d.correquisito,
        }))}
      />
    </>
  );

  return (
    <ModoDisciplinasProvider>
      <main className="flex-1">
        {publico ? (
          <Topbar
            titulo="SIGRA - FAC"
            subtitulo={
              <h2 className="font-normal max-sm:hidden">
                Ferramentas de Apoio à Coordenação
              </h2>
            }
            logoHref="/"
            semMenuUsuario
            acaoUsuario={<LoginPopover nome={usuario?.nome} />}
          />
        ) : (
          <Topbar
            titulo={"FAC · Disciplinas"}
            subtitulo={
              <Link href="/inicio" className="hover:underline">
                ← Início
              </Link>
            }
            acoes={<DisciplinasAcoes podeEditar={podeEditar} />}
          />
        )}
        {!publico && (
          <BarraEdicaoDisciplinas
            ppcAtivoAno={ppcAtivo?.ano}
            cursoSigla={cursoAtivo.sigla}
            podeEditar={podeEditar}
            podeApagar={podeApagar}
          />
        )}

        {publico ? (
          <section className="mx-auto max-w-6xl space-y-6 px-6 py-8">
            {/* Cada bloco da home é um card; mais virão ao lado/abaixo deste. */}
            <div className="space-y-6 rounded-lg border border-ufsj-gray/30 bg-card p-5 shadow-sm">
              {conteudo}
            </div>
            <div className="space-y-4 rounded-lg border border-ufsj-gray/30 bg-card p-5 shadow-sm">
              <h2 className="text-lg font-bold">Calendário acadêmico</h2>
              <CalendarioAcademico hoje={hojeBrasilia()} embutido />
            </div>
          </section>
        ) : (
          <section className="mx-auto max-w-6xl space-y-6 px-6 py-8">
            {conteudo}
          </section>
        )}
      </main>
      {publico ? (
        <Rodape />
      ) : (
        usuario && <RodapeFac usuario={usuario} />
      )}
    </ModoDisciplinasProvider>
  );
}
