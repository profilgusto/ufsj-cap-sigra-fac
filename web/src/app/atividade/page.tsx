import Link from "next/link";
import { redirect } from "next/navigation";
import { count, desc, eq } from "drizzle-orm";
import { RodapeFacSessao } from "@/components/rodape-fac";
import { Topbar } from "@/components/topbar";
import { db, tables } from "@/db";
import type { AcaoLog, EntidadeLog } from "@/db/schema";
import { getUsuarioSessao, temPapel } from "@/lib/auth";
import { classesBotao } from "@/components/botao";
import { FiltrosToggle } from "@/components/filtros-toggle";


export const metadata = { title: "Log de atividades" };

export const dynamic = "force-dynamic";

/** Rótulo humano de cada ação registrada. */
const ROTULO_ACAO: Record<AcaoLog, string> = {
  "aluno.lista_sincronizada": "Lista de alunos sincronizada",
  "aluno.criado": "Aluno cadastrado",
  "aluno.atualizado": "Aluno atualizado",
  "aluno.removido": "Aluno removido",
  "professor.criado": "Professor cadastrado",
  "professor.atualizado": "Professor atualizado",
  "professor.removido": "Professor removido",
  "disciplina.criada": "Disciplina cadastrada",
  "disciplina.atualizada": "Disciplina atualizada",
  "disciplina.revisada": "Disciplina revisada",
  "disciplina.removida": "Disciplina removida",
  "disciplina.equivalencia_atualizada": "Equivalências atualizadas",
  "semestre.criado": "Semestre criado",
  "semestre.ativado": "Semestre ativado",
  "semestre.removido": "Semestre removido",
  "oferta.criada": "Oferta criada",
  "oferta.removida": "Oferta removida",
  "oferta.professor_atribuido": "Docente atribuído",
  "oferta.professor_removido": "Docente removido",
  "oferta.revisor_atribuido": "Analista atribuído",
  "oferta.revisor_removido": "Analista removido",
  "oferta.pdf_gerado": "PDF gerado",
  "oferta.link_enviado": "Link enviado",
  "oferta.lembrete_enviado": "Lembrete enviado",
  "oferta.preenchimento_reiniciado": "Preenchimento reinicializado",
  "plano.rascunho_salvo": "Rascunho salvo",
  "plano.enviado": "Plano enviado",
  "plano.devolvido": "Plano devolvido para revisão",
  "plano.finalizado": "Plano validado",
  "plano.aprovado": "Plano aprovado",
  "plano.coletado_assinatura": "Plano coletado para assinatura",
  "plano.assinado_arquivado": "Plano assinado arquivado",
  "plano.assinado_substituido": "Plano assinado substituído",
  "plano.pdf_expirado": "PDFs expirados (retenção de 1 ano)",
  "solicitacao.recebida": "Solicitação recebida",
  "solicitacao.parecer_salvo": "Parecer salvo",
  "solicitacao.concluida": "Solicitação concluída",
  "solicitacao.janela_aberta": "Solicitações abertas",
  "solicitacao.janela_fechada": "Solicitações fechadas",
  "solicitacao.janela_programada": "Janela programada",
  "solicitacao.programacao_removida": "Programação removida",
  "solicitacao.removida": "Solicitação removida",
  "usuario.criado": "Usuário cadastrado",
  "usuario.atualizado": "Usuário atualizado",
  "usuario.senha_redefinida": "Senha redefinida",
  "usuario.removido": "Usuário removido",
  "usuario.cadastro_solicitado": "Cadastro solicitado",
  "usuario.cadastro_aceito": "Cadastro aceito",
  "usuario.cadastro_rejeitado": "Cadastro rejeitado",
  "curso.criado": "Curso cadastrado",
  "curso.atualizado": "Curso atualizado",
  "curso.ppc_por_periodo": "PPC por período atualizado",
};

/** Cor do selo por tipo de entidade afetada. */
const COR_ENTIDADE: Record<string, string> = {
  usuario: "bg-slate-100 text-slate-800",
  aluno: "bg-teal-100 text-teal-800",
  professor: "bg-blue-100 text-blue-800",
  disciplina: "bg-amber-100 text-amber-800",
  semestre: "bg-purple-100 text-purple-800",
  oferta: "bg-green-100 text-green-800",
  solicitacao: "bg-rose-100 text-rose-800",
  curso: "bg-indigo-100 text-indigo-800",
};

/** Filtros disponíveis por entidade (o "todas" é a ausência de filtro). */
const ENTIDADES: { valor: EntidadeLog; rotulo: string }[] = [
  { valor: "aluno", rotulo: "Alunos" },
  { valor: "professor", rotulo: "Professores" },
  { valor: "disciplina", rotulo: "Disciplinas" },
  { valor: "semestre", rotulo: "Semestres" },
  { valor: "oferta", rotulo: "Ofertas" },
  { valor: "solicitacao", rotulo: "Solicitações" },
  { valor: "usuario", rotulo: "Usuários" },
  { valor: "curso", rotulo: "Cursos" },
];

const POR_PAGINA = 50;

const fmtData = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "medium",
  timeZone: "America/Sao_Paulo",
});

function ehEntidade(v: string | undefined): v is EntidadeLog {
  return ENTIDADES.some((e) => e.valor === v);
}

/** Preserva os parâmetros atuais ao montar links (troca só o que for passado). */
function comParams(
  base: { entidade?: EntidadeLog; pagina: number },
  patch: { entidade?: EntidadeLog | null; pagina?: number },
): string {
  const params = new URLSearchParams();
  const entidade =
    patch.entidade === null ? undefined : (patch.entidade ?? base.entidade);
  const pagina = patch.pagina ?? base.pagina;
  if (entidade) params.set("entidade", entidade);
  if (pagina > 1) params.set("pagina", String(pagina));
  const qs = params.toString();
  return qs ? `/atividade?${qs}` : "/atividade";
}

export default async function AtividadePage({
  searchParams,
}: {
  searchParams: Promise<{ entidade?: string; pagina?: string }>;
}) {
  const sessao = await getUsuarioSessao();
  if (!sessao) redirect("/login");
  if (!temPapel(sessao.papel, "admin")) redirect("/inicio");

  const sp = await searchParams;
  const entidade = ehEntidade(sp.entidade) ? sp.entidade : undefined;
  // Só administradores chegam aqui: veem o log inteiro, de todos os cursos.
  const filtro = entidade ? eq(tables.logAtividade.entidade, entidade) : undefined;

  const [{ total }] = await db
    .select({ total: count() })
    .from(tables.logAtividade)
    .where(filtro);

  const totalPaginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const paginaBruta = Number.parseInt(sp.pagina ?? "1", 10);
  const pagina = Math.min(
    Math.max(1, Number.isNaN(paginaBruta) ? 1 : paginaBruta),
    totalPaginas,
  );

  const eventos = await db
    .select()
    .from(tables.logAtividade)
    .where(filtro)
    .orderBy(desc(tables.logAtividade.criadoEm))
    .limit(POR_PAGINA)
    .offset((pagina - 1) * POR_PAGINA);

  const base = { entidade, pagina };
  const inicio = total === 0 ? 0 : (pagina - 1) * POR_PAGINA + 1;
  const fim = (pagina - 1) * POR_PAGINA + eventos.length;

  return (
    <>
      <main className="flex-1">
        <Topbar
          titulo="FAC · Log de atividades"
          subtitulo={
            <Link href="/inicio" className="hover:underline">
              ← Início
            </Link>
          }
        />

        <section className="mx-auto max-w-5xl space-y-4 px-6 py-8">
          <div className="overflow-x-auto rounded-lg border border-ufsj-gray/30 bg-card shadow-sm">
            <table className="tabela-cards w-full text-sm">
              <thead className="border-b border-ufsj-gray/20 text-left text-ufsj-gray">
                <FiltrosToggle
                  tituloDestacado
                  titulo="Log de atividades"
                  colSpan={4}
                  ativo={Boolean(entidade)}
                >
                  <div className="space-y-1.5 text-center">
                    <span className="block text-xs font-medium uppercase tracking-wide text-ufsj-gray">
                      Filtros - Tipo de registro
                    </span>
                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      <Link
                        href={comParams(base, { entidade: null, pagina: 1 })}
                        className={`rounded-full border px-4 py-1.5 text-sm transition-colors ${
                          entidade
                            ? "border-ufsj-gray/30 bg-transparent text-ink hover:bg-ufsj-gray/10"
                            : "border-ufsj-gray bg-ufsj-gray font-bold text-surface"
                        }`}
                      >
                        Todas
                      </Link>
                      {ENTIDADES.map((e) => (
                        <Link
                          key={e.valor}
                          href={comParams(base, { entidade: e.valor, pagina: 1 })}
                          className={`rounded-full border px-4 py-1.5 text-sm transition-colors ${
                            entidade === e.valor
                              ? "border-ufsj-gray bg-ufsj-gray font-bold text-surface"
                              : "border-ufsj-gray/30 bg-transparent text-ink hover:bg-ufsj-gray/10"
                          }`}
                        >
                          {e.rotulo}
                        </Link>
                      ))}
                    </div>
                  </div>
                </FiltrosToggle>
                <tr className="col-desktop">
                  <th className="whitespace-nowrap px-4 py-3 font-medium">
                    Quando
                  </th>
                  <th className="px-4 py-3 font-medium">Ação</th>
                  <th className="px-4 py-3 font-medium">Descrição</th>
                  <th className="px-4 py-3 font-medium">Por</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ufsj-gray/15">
                {eventos.map((e) => (
                  <tr key={e.id} className="align-top hover:bg-titulo-tabela">
                    <td className="inline-mobile whitespace-nowrap px-4 py-3 text-ufsj-gray">
                      {fmtData.format(e.criadoEm)}
                    </td>
                    <td className="inline-mobile whitespace-nowrap px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          COR_ENTIDADE[e.entidade] ??
                          "bg-gray-100 text-gray-800"
                        }`}
                      >
                        {ROTULO_ACAO[e.acao as AcaoLog] ?? e.acao}
                      </span>
                    </td>
                    <td className="px-4 py-3">{e.descricao}</td>
                    <td data-label="Por" className="px-4 py-3 text-ufsj-gray">
                      {e.ator ?? "—"}
                    </td>
                  </tr>
                ))}
                {eventos.length === 0 && (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-6 text-center text-ufsj-gray"
                    >
                      Nenhuma atividade registrada para este filtro.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-sm text-ufsj-gray">
            <span>
              {total > 0
                ? `${inicio}–${fim} de ${total} evento(s)`
                : "0 evento(s)"}
            </span>
            <div className="flex items-center gap-2">
              {pagina > 1 ? (
                <Link
                  href={comParams(base, { pagina: pagina - 1 })}
                  className={classesBotao({ tamanho: "xs" })}
                >
                  ← Anterior
                </Link>
              ) : (
                <span className="rounded border border-ufsj-gray/20 px-3 py-1 opacity-50">
                  ← Anterior
                </span>
              )}
              <span>
                Página {pagina} de {totalPaginas}
              </span>
              {pagina < totalPaginas ? (
                <Link
                  href={comParams(base, { pagina: pagina + 1 })}
                  className={classesBotao({ tamanho: "xs" })}
                >
                  Próxima →
                </Link>
              ) : (
                <span className="rounded border border-ufsj-gray/20 px-3 py-1 opacity-50">
                  Próxima →
                </span>
              )}
            </div>
          </div>
        </section>
      </main>
      <RodapeFacSessao />
    </>
  );
}
