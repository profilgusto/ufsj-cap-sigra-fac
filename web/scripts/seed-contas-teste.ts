/**
 * Seed de contas de teste — uma para cada papel e cada curso.
 * Uso (na raiz de web/, com o Postgres do compose no ar):
 *   node scripts/seed-contas-teste.ts
 * Idempotente: reexecutar reafirma senha/papel/curso/ativo.
 */
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { curso, usuario } from "../src/db/schema.ts";
import { hashSenha } from "../src/lib/senha.ts";

const SENHA = "teste1234";

const client = postgres(
  process.env.DATABASE_URL ?? "postgres://planos:planos@localhost:5432/planos",
);
const db = drizzle(client);

const cursos = await db
  .select({ id: curso.id, sigla: curso.sigla, nome: curso.nome })
  .from(curso);
const idPorSigla = new Map(cursos.map((c) => [c.sigla, c.id]));

type Conta = {
  nome: string;
  email: string;
  papel: "colegiado" | "coordenacao" | "sigra" | "admin";
  cursoSigla: string | null; // coordenacao e colegiado; null em sigra e admin
};

const contas: Conta[] = [
  { nome: "Admin Teste", email: "admin@teste.local", papel: "admin", cursoSigla: null },
  { nome: "SIGRA Teste", email: "sigra@teste.local", papel: "sigra", cursoSigla: null },
  ...cursos.flatMap((c): Conta[] => [
    {
      nome: `Coord. ${c.nome}`,
      email: `coord.${c.sigla}@teste.local`,
      papel: "coordenacao",
      cursoSigla: c.sigla,
    },
    {
      nome: `Colegiado ${c.nome}`,
      email: `colegiado.${c.sigla}@teste.local`,
      papel: "colegiado",
      cursoSigla: c.sigla,
    },
  ]),
];

for (const conta of contas) {
  const cursoId = conta.cursoSigla
    ? (idPorSigla.get(conta.cursoSigla) ?? null)
    : null;
  await db
    .insert(usuario)
    .values({
      nome: conta.nome,
      email: conta.email,
      senhaHash: hashSenha(SENHA),
      papel: conta.papel,
      cursoId,
      ativo: true,
    })
    .onConflictDoUpdate({
      target: usuario.email,
      set: { nome: conta.nome, senhaHash: hashSenha(SENHA), papel: conta.papel, cursoId, ativo: true },
    });
  console.log(`ok: ${conta.email} (${conta.papel}${conta.cursoSigla ? " / " + conta.cursoSigla : ""})`);
}

await client.end();
