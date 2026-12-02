import { sql } from "drizzle-orm";
import { db, tables } from "@/db";

/** Dados do discente identificado na lista sincronizada do SIGAA. */
export type DiscenteIdentificado = {
  nome: string;
  matricula: string;
  cursoId: string;
};

/**
 * Busca o discente pelo email institucional (case-insensitive, pois a lista do
 * SIGAA preserva o texto original do PDF). Retorna null quando o email não
 * consta na lista — ou quando aparece em MAIS de um curso (ambíguo) — e o
 * formulário passa a pedir nome/matrícula (e curso) manualmente.
 */
export async function buscarDiscentePorEmail(
  email: string,
): Promise<DiscenteIdentificado | null> {
  const alvo = email.trim().toLowerCase();
  const rows = await db
    .select({
      nome: tables.aluno.nome,
      matricula: tables.aluno.matricula,
      cursoId: tables.aluno.cursoId,
    })
    .from(tables.aluno)
    .where(sql`lower(${tables.aluno.email}) = ${alvo}`)
    .limit(2);
  if (rows.length !== 1) return null;
  return rows[0];
}
