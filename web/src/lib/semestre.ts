import { and, eq, isNotNull, lte } from "drizzle-orm";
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
