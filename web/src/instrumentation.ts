/**
 * Executado uma vez na subida de cada instância do servidor Next. Usado aqui
 * para iniciar o job agendado que efetiva as programações da janela de
 * solicitações. Restrito ao runtime Node.js (o agendador acessa o banco) e com
 * import dinâmico para não carregar o driver no runtime Edge.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { iniciarAgendadorProgramacao } = await import("@/lib/agendador");
  iniciarAgendadorProgramacao();
}
