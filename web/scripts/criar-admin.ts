/**
 * Cria (ou promove) o usuário administrador inicial — bootstrap do login.
 *
 * Uso (na raiz de web/, com o Postgres do compose no ar e após as migrações):
 *   npm run criar:admin -- "Nome Completo" email@ufsj.edu.br senha
 *
 * Se o email já existir, atualiza nome/senha e garante papel admin + ativo.
 * Os demais usuários devem ser cadastrados pela própria app, em /usuarios.
 */
import { drizzle } from "drizzle-orm/postgres-js";
import { eq } from "drizzle-orm";
import postgres from "postgres";
import { usuario } from "../src/db/schema.ts";
import { hashSenha } from "../src/lib/senha.ts";

const [nome, emailBruto, senha] = process.argv.slice(2);
if (!nome || !emailBruto || !senha) {
  console.error('uso: npm run criar:admin -- "Nome Completo" email senha');
  process.exit(1);
}
if (senha.length < 8) {
  console.error("a senha deve ter pelo menos 8 caracteres");
  process.exit(1);
}
const email = emailBruto.trim().toLowerCase();

const client = postgres(
  process.env.DATABASE_URL ?? "postgres://planos:planos@localhost:5432/planos",
);
const db = drizzle(client);

const senhaHash = hashSenha(senha);
const [criado] = await db
  .insert(usuario)
  .values({ nome, email, senhaHash, papel: "admin" })
  .onConflictDoUpdate({
    target: usuario.email,
    set: { nome, senhaHash, papel: "admin", ativo: true },
  })
  .returning({ id: usuario.id });

console.log(`admin pronto: ${nome} <${email}> (${criado.id})`);
await client.end();
