/**
 * Executado uma vez na subida de cada instância do servidor Next. Usado aqui
 * para iniciar o job agendado que efetiva as programações da janela de
 * solicitações. Restrito ao runtime Node.js (o agendador acessa o banco) e com
 * import dinâmico para não carregar o driver no runtime Edge.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NODE_ENV === "production") exigirSegredosDeProducao();
  const { iniciarAgendadorProgramacao } = await import("@/lib/agendador");
  iniciarAgendadorProgramacao();
}

/**
 * Em produção, recusa subir com os valores padrão do compose/.env.example
 * (públicos no repositório). Falha cedo e com mensagem clara.
 */
function exigirSegredosDeProducao() {
  const problemas: string[] = [];
  const jwt = process.env.JWT_SECRET ?? "";
  if (jwt.length < 32)
    problemas.push("JWT_SECRET precisa ter ao menos 32 caracteres (openssl rand -hex 32)");
  if (/^dev-secret/.test(jwt))
    problemas.push("JWT_SECRET é o valor padrão de dev");
  if (/^0+[12]?$/.test(process.env.S3_SECRET_KEY ?? ""))
    problemas.push("S3_SECRET_KEY é o valor padrão de dev");
  if (/^GK0+1$/.test(process.env.S3_ACCESS_KEY ?? ""))
    problemas.push("S3_ACCESS_KEY é o valor padrão de dev");
  if (/^postgres:\/\/planos:planos@/.test(process.env.DATABASE_URL ?? ""))
    problemas.push("a senha do Postgres (POSTGRES_PASSWORD) é o padrão 'planos'");
  if (problemas.length)
    throw new Error(
      `Configuração insegura para produção: ${problemas.join("; ")}. ` +
        "Gere valores próprios no .env (veja .env.example).",
    );
}
