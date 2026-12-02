import { and, desc, eq, isNotNull, lte } from "drizzle-orm";
import { db, tables } from "@/db";
import { registrarEvento } from "@/lib/log";

type Semestre = typeof tables.semestre.$inferSelect;

/**
 * Aplica a programação da janela caso já esteja vencida: no horário marcado,
 * `inscricoesAbertas` passa a valer `inscricoesProgramadoAbrir` e a programação
 * é limpa. É preguiçoso (roda na leitura) para dispensar um cron/worker — a
 * primeira leitura após o horário efetiva a mudança e registra o evento.
 */
async function aplicarProgramacaoPendente(s: Semestre): Promise<Semestre> {
  if (
    !s.inscricoesProgramadoEm ||
    s.inscricoesProgramadoEm.getTime() > Date.now()
  )
    return s;

  const abrir = s.inscricoesProgramadoAbrir ?? false;
  await db
    .update(tables.semestre)
    .set({
      inscricoesAbertas: abrir,
      inscricoesProgramadoEm: null,
      inscricoesProgramadoAbrir: null,
    })
    .where(eq(tables.semestre.id, s.id));

  await registrarEvento({
    acao: abrir ? "solicitacao.janela_aberta" : "solicitacao.janela_fechada",
    entidade: "semestre",
    entidadeId: s.id,
    ator: "programação automática",
    descricao: `Solicitações de inscrição ${abrir ? "abertas" : "fechadas"} por programação para ${s.ano}/${s.numero}`,
  });

  return {
    ...s,
    inscricoesAbertas: abrir,
    inscricoesProgramadoEm: null,
    inscricoesProgramadoAbrir: null,
  };
}

/**
 * Semestre ativo do curso informado (ou null se nenhum), com programação já
 * aplicada. Cada curso tem no máximo um ativo (índice parcial no banco).
 */
export async function semestreAtivo(cursoId: string) {
  const [ativo] = await db
    .select()
    .from(tables.semestre)
    .where(
      and(eq(tables.semestre.ativo, true), eq(tables.semestre.cursoId, cursoId)),
    );
  if (!ativo) return null;
  return aplicarProgramacaoPendente(ativo);
}

/** Valor de `?semestre=` para um semestre (ex.: "2026-1"). */
export function semestreParam(s: { ano: number; numero: number }): string {
  return `${s.ano}-${s.numero}`;
}

/** Todos os semestres do curso, do mais recente ao mais antigo. */
export async function semestresDoCurso(cursoId: string): Promise<Semestre[]> {
  return db
    .select()
    .from(tables.semestre)
    .where(eq(tables.semestre.cursoId, cursoId))
    .orderBy(desc(tables.semestre.ano), desc(tables.semestre.numero));
}

/**
 * Semestre a exibir nas páginas por semestre (Ofertas, Planos de Ensino,
 * Inscrição Periódica): o de `?semestre=ANO-N` quando existir no curso; senão o
 * vigente (ativo); senão o mais recente. Devolve também a lista para o seletor.
 * `selecionado` é null apenas se o curso não tiver nenhum semestre.
 */
export async function resolverSemestre(
  cursoId: string,
  param: string | undefined,
): Promise<{ semestres: Semestre[]; selecionado: Semestre | null }> {
  const semestres = await semestresDoCurso(cursoId);
  const escolhido =
    (param ? semestres.find((s) => semestreParam(s) === param) : undefined) ??
    semestres.find((s) => s.ativo) ??
    semestres[0];
  if (!escolhido) return { semestres, selecionado: null };
  // Programação da janela só existe de fato no semestre vigente, mas aplicá-la
  // em qualquer um é inofensivo (sem programação vencida, devolve o mesmo).
  const selecionado = await aplicarProgramacaoPendente(escolhido);
  return {
    semestres: semestres.map((s) => (s.id === selecionado.id ? selecionado : s)),
    selecionado,
  };
}

/**
 * Semestre `semestreId` SE pertencer ao curso (null caso contrário). Usado
 * pelas server actions, cujo id vem do cliente.
 */
export async function semestreDoCurso(cursoId: string, semestreId: string) {
  const [s] = await db
    .select()
    .from(tables.semestre)
    .where(
      and(
        eq(tables.semestre.id, semestreId),
        eq(tables.semestre.cursoId, cursoId),
      ),
    );
  return s ?? null;
}

/**
 * Semestres ativos de TODOS os cursos, com programações aplicadas. Base para
 * o formulário público descobrir quais cursos estão com a janela aberta.
 */
export async function semestresAtivos(): Promise<Semestre[]> {
  const ativos = await db
    .select()
    .from(tables.semestre)
    .where(eq(tables.semestre.ativo, true));
  return Promise.all(ativos.map(aplicarProgramacaoPendente));
}

/**
 * Aplica, de uma vez, todas as programações já vencidas. Chamada pelo job
 * agendado (ver lib/agendador.ts) para efetivar as trocas no horário, sem
 * depender de alguém carregar a página. Retorna quantas foram aplicadas.
 */
export async function aplicarProgramacoesVencidas(): Promise<number> {
  const vencidas = await db
    .select()
    .from(tables.semestre)
    .where(
      and(
        isNotNull(tables.semestre.inscricoesProgramadoEm),
        lte(tables.semestre.inscricoesProgramadoEm, new Date()),
      ),
    );
  for (const s of vencidas) await aplicarProgramacaoPendente(s);
  return vencidas.length;
}
