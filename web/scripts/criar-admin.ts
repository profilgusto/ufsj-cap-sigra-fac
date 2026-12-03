/**
 * Cria (ou promove) o usuário administrador inicial — bootstrap do login.
 *
 * Uso (na raiz de web/, com o Postgres do compose no ar e após as migrações):
 *   FAC_ADMIN_SENHA='...' npm run criar:admin -- "Nome Completo" email@ufsj.edu.br
 *   (ou, menos seguro: npm run criar:admin -- "Nome Completo" email senha)
 *
 * Se o email já existir, atualiza nome/senha e garante papel admin + ativo.
 * Os demais usuários devem ser cadastrados pela própria app, em /usuarios.
 */
import { drizzle } from "drizzle-orm/postgres-js";
import { eq } from "drizzle-orm";
import postgres from "postgres";
import { usuario } from "../src/db/schema.ts";
import { hashSenha } from "../src/lib/senha.ts";

// A senha pode vir de FAC_ADMIN_SENHA (não fica no histórico do shell nem na
// lista de processos); o 3º argumento continua aceito por compatibilidade.
const [nome, emailBruto, senhaArg] = process.argv.slice(2);
const senha = process.env.FAC_ADMIN_SENHA ?? senhaArg;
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
