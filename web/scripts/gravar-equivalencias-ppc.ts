/**
 * Grava em `disciplina_equivalencia` as equivalências entre dois PPCs de um
 * curso, a partir de data/equivalencias-ppc/*.json (idempotente; só acrescenta).
 *
 * Cada arquivo: { curso, anoAntigo, anoNovo, pares: [{ antigos: [nomes], novos: [nomes] }] }
 * (transcrito da tabela de equivalência do PPC; cada linha vale para o produto
 * cartesiano antigos × novos, como em seed-equivalencias.ts).
 *
 * Uso (na raiz de web/):
 *   node scripts/gravar-equivalencias-ppc.ts --dry
 *   node scripts/gravar-equivalencias-ppc.ts
 *
 * Nomes são resolvidos sem acento/caixa. Se algum não casar, nada é gravado.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { and, eq } from "drizzle-orm";
import postgres from "postgres";
import { curso, ppc, disciplina, disciplinaEquivalencia } from "../src/db/schema.ts";
import { normalizarNome } from "../src/app/disciplinas/equivalencias.ts";

type Arquivo = {
  curso: string;
  anoAntigo: number;
  anoNovo: number;
  pares: { antigos: string[]; novos: string[] }[];
};

const dry = process.argv.includes("--dry");
const dir = resolve(import.meta.dirname, "../../data/equivalencias-ppc");
const arquivos = readdirSync(dir).filter((f) => f.endsWith(".json")).sort();

const client = postgres(
  process.env.DATABASE_URL ?? "postgres://planos:planos@localhost:5432/planos",
);
const db = drizzle(client);

async function disciplinasDe(sigla: string, ano: number) {
  const rows = await db
    .select({ id: disciplina.id, nome: disciplina.componenteCurricular })
    .from(disciplina)
    .innerJoin(ppc, eq(ppc.id, disciplina.ppcId))
    .innerJoin(curso, eq(curso.id, ppc.cursoId))
    .where(and(eq(curso.sigla, sigla), eq(ppc.ano, ano)));
  return new Map(rows.map((r) => [normalizarNome(r.nome), r.id]));
}

const erros: string[] = [];
const pares = new Map<string, [string, string]>();

for (const f of arquivos) {
  const a: Arquivo = JSON.parse(readFileSync(join(dir, f), "utf8"));
  const antigas = await disciplinasDe(a.curso, a.anoAntigo);
  const novas = await disciplinasDe(a.curso, a.anoNovo);
  if (antigas.size === 0 || novas.size === 0) {
    erros.push(`${f}: PPC ${a.anoAntigo} ou ${a.anoNovo} sem disciplinas no banco`);
    continue;
  }
  for (const [i, linha] of a.pares.entries()) {
    const ids = (nomes: string[], mapa: Map<string, string>, ano: number) =>
      nomes.flatMap((n) => {
        const id = mapa.get(normalizarNome(n));
        if (!id) erros.push(`${f} linha ${i + 1}: "${n}" não existe no PPC ${ano}`);
        return id ? [id] : [];
      });
    const ant = ids(linha.antigos, antigas, a.anoAntigo);
    const nov = ids(linha.novos, novas, a.anoNovo);
    for (const x of ant)
      for (const y of nov) {
        const [p, q] = x < y ? [x, y] : [y, x]; // ordem canônica
        pares.set(p + q, [p, q]);
      }
  }
}

if (erros.length > 0) {
  console.error("Nomes sem correspondência (nada foi gravado):\n" + erros.map((e) => " - " + e).join("\n"));
  await client.end();
  process.exit(1);
}

const lista = [...pares.values()];
if (dry) {
  console.log(`(simulação) ${lista.length} pares resolvidos.`);
} else {
  let novos = 0;
  for (const [a, b] of lista) {
    const r = await db
      .insert(disciplinaEquivalencia)
      .values({ disciplinaAId: a, disciplinaBId: b })
      .onConflictDoNothing()
      .returning();
    novos += r.length;
  }
  console.log(`Equivalências: ${novos} novas, ${lista.length - novos} já existiam.`);
}
await client.end();
