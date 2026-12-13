/**
 * Importa um arquivo data/ppc-*.json para o banco (upsert idempotente).
 *
 * Uso (na raiz de web/, com o Postgres do compose no ar):
 *   npm run import:ppc -- --curso mecatronica ../data/ppc-2023.json
 *   (opcional) --arquivo "ppcs-cursos-cap/<curso>/<arquivo>.pdf"  → PDF do PPC, relativo a public/
 *
 * - Valida o JSON com Zod antes de tocar no banco.
 * - Upsert do PPC por (curso_id, ano) e das disciplinas por
 *   (ppc_id, componente_curricular).
 * - Reimportar uma disciplina JÁ REVISADA sobrescreve os campos e zera `revisado`
 *   (o conteúdo mudou; precisa de nova conferência).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { drizzle } from "drizzle-orm/postgres-js";
import { eq, sql } from "drizzle-orm";
import postgres from "postgres";
import { curso, ppc, disciplina } from "../src/db/schema.ts";
import { ppcJsonSchema } from "../src/lib/ppc-schema.ts";

const { values, positionals } = parseArgs({
  args: process.argv.slice(2),
  options: { curso: { type: "string" }, arquivo: { type: "string" } },
  allowPositionals: true,
});

const file = positionals[0];
if (!file || !values.curso) {
  console.error("uso: npm run import:ppc -- --curso <sigla> <caminho/do/ppc.json>");
  process.exit(1);
}

const raw = JSON.parse(readFileSync(resolve(file), "utf8"));
const parsed = ppcJsonSchema.safeParse(raw);
if (!parsed.success) {
  console.error("JSON inválido:");
  console.error(parsed.error.issues.slice(0, 20));
  process.exit(1);
}
const data = parsed.data;

const client = postgres(
  process.env.DATABASE_URL ?? "postgres://planos:planos@localhost:5432/planos",
);
const db = drizzle(client);

const [cursoRow] = await db
  .select()
  .from(curso)
  .where(eq(curso.sigla, values.curso));
if (!cursoRow) {
  console.error(`curso não encontrado: "${values.curso}"`);
  process.exit(1);
}

const [ppcRow] = await db
  .insert(ppc)
  .values({
    cursoId: cursoRow.id,
    ano: data.ppc.ano,
    rotulo: data.ppc.rotulo,
    arquivoPdf: values.arquivo ?? null,
    // PPC novo nasce sem períodos (99); a coordenação atribui em Graduação → PPC por período
    vigenteDe: 99,
    vigenteAte: 99,
  })
  .onConflictDoUpdate({
    target: [ppc.cursoId, ppc.ano],
    set: {
      rotulo: data.ppc.rotulo,
      // só troca o PDF se --arquivo foi informado
      ...(values.arquivo ? { arquivoPdf: values.arquivo } : {}),
    },
  })
  .returning();

let inseridas = 0;
let atualizadas = 0;

for (const d of data.disciplinas) {
  const values = {
    ppcId: ppcRow.id,
    componenteCurricular: d.componente_curricular,
    periodo: d.natureza === "Optativa" ? "-" : d.periodo,
    curriculo: d.curriculo,
    unidadeAcademica: d.unidade_academica,
    grau: d.grau,
    natureza: d.natureza,
    turno: d.turno,
    codigoSigaa: d.codigo_sigaa,
    chTotal: d.ch_total,
    chTeorica: d.ch_teorica,
    chPratica: d.ch_pratica,
    preRequisito: d.pre_requisito,
    correquisito: d.correquisito,
    ementa: d.ementa,
    objetivos: d.objetivos,
    bibliografiaBasica: d.bibliografia_basica,
    bibliografiaComplementar: d.bibliografia_complementar,
    paginaPpc: d.pagina_ppc,
  };

  const res = await db
    .insert(disciplina)
    .values(values)
    .onConflictDoUpdate({
      target: [disciplina.ppcId, disciplina.componenteCurricular],
      set: { ...values, revisado: false },
    })
    .returning({ inserted: sql<boolean>`(xmax = 0)` });

  if (res[0]?.inserted) inseridas++;
  else atualizadas++;
}

const total = await db.$count(disciplina, eq(disciplina.ppcId, ppcRow.id));
console.log(
  `PPC ${data.ppc.ano}: ${inseridas} inseridas, ${atualizadas} atualizadas, ${total} no total.`,
);
await client.end();
