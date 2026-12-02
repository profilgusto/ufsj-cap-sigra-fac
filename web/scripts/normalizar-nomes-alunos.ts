/**
 * Normaliza os nomes já gravados na tabela `aluno` para "caixa de título"
 * (src/lib/nome.ts): a maioria veio do SIGAA em CAIXA ALTA. Idempotente —
 * atualiza apenas as linhas cujo nome mudaria. Depois desta correção, novas
 * importações já gravam normalizado (a extração aplica a mesma função).
 *
 * Uso (na raiz de web/, com o Postgres do compose no ar):
 *   npm run normalizar:alunos
 */
import { eq } from "drizzle-orm";
import { db, tables } from "../src/db/index.ts";
import { formatarNomeProprio } from "../src/lib/nome.ts";

const alunos = await db
  .select({ id: tables.aluno.id, nome: tables.aluno.nome })
  .from(tables.aluno);

let atualizados = 0;
for (const a of alunos) {
  const normalizado = formatarNomeProprio(a.nome);
  if (normalizado === a.nome) continue;
  await db
    .update(tables.aluno)
    .set({ nome: normalizado })
    .where(eq(tables.aluno.id, a.id));
  console.log(`${a.nome}  →  ${normalizado}`);
  atualizados++;
}

console.log(`\n${atualizados} de ${alunos.length} nome(s) normalizado(s).`);
process.exit(0);
