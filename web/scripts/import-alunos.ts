/**
 * Sincroniza a tabela `aluno` diretamente com o PDF "Lista de Email dos
 * Alunos com Vínculo" do SIGAA — a mesma extração e sincronização-espelho do
 * upload na página /alunos (src/lib/alunos-pdf.ts + src/lib/alunos-sync.ts):
 * insere matrículas novas, atualiza registros que mudaram e remove quem não
 * aparece mais na lista DO CURSO informado.
 *
 * Uso (na raiz de web/, com o Postgres do compose no ar e após as migrações):
 *   npm run import:alunos -- --curso mecatronica /caminho/para/lista-sigaa.pdf
 */
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { eq } from "drizzle-orm";
import { db, tables } from "../src/db/index.ts";
import { extrairAlunosDoPdf } from "../src/lib/alunos-pdf.ts";
import { sincronizarAlunos } from "../src/lib/alunos-sync.ts";

const { values, positionals } = parseArgs({
  args: process.argv.slice(2),
  options: { curso: { type: "string" } },
  allowPositionals: true,
});

const caminho = positionals[0];
if (!caminho || !values.curso) {
  console.error(
    "uso: npm run import:alunos -- --curso <sigla> /caminho/para/lista-sigaa.pdf",
  );
  process.exit(1);
}

const [curso] = await db
  .select()
  .from(tables.curso)
  .where(eq(tables.curso.sigla, values.curso));
if (!curso) {
  console.error(`curso não encontrado: "${values.curso}"`);
  process.exit(1);
}

const extraidos = await extrairAlunosDoPdf(new Uint8Array(readFileSync(caminho)));
const r = await sincronizarAlunos(
  extraidos,
  `CLI: ${caminho.split("/").pop()}`,
  curso.id,
);
console.log(
  `sincronizado (${curso.nome}): ${r.total} com vínculo — ${r.inseridos} inserido(s), ` +
    `${r.atualizados} atualizado(s), ${r.removidos} removido(s)`,
);
process.exit(0);
