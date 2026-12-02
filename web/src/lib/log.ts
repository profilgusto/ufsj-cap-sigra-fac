// Imports relativos com extensão para que este módulo também rode fora do
// bundler (scripts de linha de comando via `node`).
import { db, tables } from "../db/index.ts";
import type { AcaoLog, EntidadeLog } from "../db/schema.ts";

/**
 * Executor mínimo compartilhado por `db` e por uma transação (`tx`), para que o
 * registro do evento possa participar da mesma transação da mutação quando
 * necessário (ex.: ativação de semestre).
 */
type Executor = Pick<typeof db, "insert">;

export type Evento = {
  acao: AcaoLog;
  entidade: EntidadeLog;
  entidadeId?: string | null;
  descricao: string;
  /** Curso a que a ação se refere; null quando não há contexto de curso. */
  cursoId?: string | null;
  /** Padrão: "coordenação". Passe o docente no fluxo de edição via link. */
  ator?: string | null;
  dados?: Record<string, unknown> | null;
};

/** Registra um evento na trilha de auditoria (`log_atividade`). */
export async function registrarEvento(
  evento: Evento,
  executor: Executor = db,
): Promise<void> {
  await executor.insert(tables.logAtividade).values({
    acao: evento.acao,
    entidade: evento.entidade,
    entidadeId: evento.entidadeId ?? null,
    descricao: evento.descricao,
    cursoId: evento.cursoId ?? null,
    ator: evento.ator ?? "coordenação",
    dados: evento.dados ?? null,
  });
}
