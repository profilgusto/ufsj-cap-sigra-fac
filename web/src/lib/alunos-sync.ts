/**
 * Sincronização-espelho da tabela `aluno` com a lista extraída do PDF do
 * SIGAA (src/lib/alunos-pdf.ts), POR CURSO: insere matrículas novas, atualiza
 * registros que mudaram (nome/email/semestre de ingresso) e REMOVE quem não aparece mais
 * na lista — a tabela reflete sempre o último relatório importado daquele
 * curso; alunos dos demais cursos não são tocados. Determinística, por
 * comparação campo a campo; usada pela server action de upload (/alunos) e
 * pelo import de linha de comando (scripts/import-alunos.ts).
 */
// Imports relativos com extensão para que este módulo também rode fora do
// bundler (scripts/import-alunos.ts via `node`).
import { and, eq, inArray, sql } from "drizzle-orm";
import { db, tables } from "../db/index.ts";
import type { AlunoExtraido } from "./alunos-pdf.ts";
import { registrarEvento } from "./log.ts";

export type ResultadoSync = {
  total: number;
  inseridos: number;
  atualizados: number;
  removidos: number;
};

/** Dados de um aluno exibidos na prévia (colunas de adicionar/remover). */
export type AlunoResumo = {
  matricula: string;
  nome: string;
  periodoIngresso: string;
};

/** Prévia da sincronização: o que mudaria se a lista fosse aplicada agora. */
export type PreviaSync = {
  total: number;
  adicionar: AlunoResumo[];
  remover: AlunoResumo[];
  atualizar: number;
};

type Atual = typeof tables.aluno.$inferSelect;

/**
 * Compara a lista extraída com os alunos atuais DO CURSO e classifica cada
 * registro em inserir / atualizar / remover — sem tocar no banco. Reutilizada
 * pela prévia (dry-run, /alunos) e pela própria gravação, para não divergirem.
 */
export function calcularDiffAlunos(
  extraidos: AlunoExtraido[],
  atuais: Atual[],
) {
  const atuaisPorMatricula = new Map(atuais.map((a) => [a.matricula, a]));
  const matriculasNovas = new Set(extraidos.map((a) => a.matricula));

  const inserir = extraidos.filter((a) => !atuaisPorMatricula.has(a.matricula));
  const atualizar = extraidos.filter((a) => {
    const atual = atuaisPorMatricula.get(a.matricula);
    return (
      atual &&
      (atual.nome !== a.nome ||
        atual.email !== a.email ||
        atual.periodoIngresso !== a.periodoIngresso)
    );
  });
  const remover = atuais.filter((a) => !matriculasNovas.has(a.matricula));
  return { inserir, atualizar, remover };
}

const resumo = (a: AlunoResumo): AlunoResumo => ({
  matricula: a.matricula,
  nome: a.nome,
  periodoIngresso: a.periodoIngresso,
});

/**
 * Calcula a prévia da sincronização (o que seria adicionado/removido/atualizado)
 * sem gravar nada. Alimenta a etapa de confirmação manual do upload em /alunos.
 */
export async function preverSincronizacao(
  extraidos: AlunoExtraido[],
  cursoId: string,
): Promise<PreviaSync> {
  const atuais = await db
    .select()
    .from(tables.aluno)
    .where(eq(tables.aluno.cursoId, cursoId));
  const { inserir, atualizar, remover } = calcularDiffAlunos(extraidos, atuais);
  return {
    total: extraidos.length,
    adicionar: inserir.map(resumo),
    remover: remover.map(resumo),
    atualizar: atualizar.length,
  };
}

export async function sincronizarAlunos(
  extraidos: AlunoExtraido[],
  origem: string,
  cursoId: string,
): Promise<ResultadoSync> {
  const resultado = await db.transaction(async (tx) => {
    const atuais = await tx
      .select()
      .from(tables.aluno)
      .where(eq(tables.aluno.cursoId, cursoId));
    const { inserir, atualizar, remover } = calcularDiffAlunos(
      extraidos,
      atuais,
    );
    const removerIds = remover.map((a) => a.id);

    if (inserir.length > 0) {
      // Upsert por matrícula: se o aluno já existir em OUTRO curso
      // (transferência interna), a linha muda de curso em vez de violar a
      // unicidade global da matrícula.
      await tx
        .insert(tables.aluno)
        .values(inserir.map((a) => ({ ...a, cursoId })))
        .onConflictDoUpdate({
          target: tables.aluno.matricula,
          set: {
            cursoId,
            nome: sql`excluded.nome`,
            email: sql`excluded.email`,
            periodoIngresso: sql`excluded.periodo_ingresso`,
          },
        });
    }
    for (const a of atualizar) {
      await tx
        .update(tables.aluno)
        .set({
          nome: a.nome,
          email: a.email,
          periodoIngresso: a.periodoIngresso,
        })
        .where(
          and(
            eq(tables.aluno.matricula, a.matricula),
            eq(tables.aluno.cursoId, cursoId),
          ),
        );
    }
    if (removerIds.length > 0) {
      await tx.delete(tables.aluno).where(inArray(tables.aluno.id, removerIds));
    }

    const resultado: ResultadoSync = {
      total: extraidos.length,
      inseridos: inserir.length,
      atualizados: atualizar.length,
      removidos: removerIds.length,
    };
    await registrarEvento(
      {
        acao: "aluno.lista_sincronizada",
        entidade: "aluno",
        cursoId,
        descricao:
          `Lista de alunos sincronizada (${origem}): ${resultado.total} com vínculo — ` +
          `${resultado.inseridos} inserido(s), ${resultado.atualizados} atualizado(s), ` +
          `${resultado.removidos} removido(s)`,
        dados: { origem, ...resultado },
      },
      tx,
    );
    return resultado;
  });
  return resultado;
}
