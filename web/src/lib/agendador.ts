import { purgarTentativasAntigas } from "@/lib/limite-acesso";
import { expirarPdfsAntigos } from "@/lib/retencao-pdf";
import { aplicarProgramacoesVencidas } from "@/lib/semestre";

/** Cadência da verificação. A UI programa com precisão de minuto. */
const INTERVALO_MS = 60_000;

/** A retenção de PDFs não precisa da cadência de minuto: roda no máx. 1x/hora. */
const INTERVALO_RETENCAO_MS = 60 * 60_000;

let iniciado = false;
let ultimaRetencao = 0;

/**
 * Job agendado em processo: a cada minuto efetiva as programações de
 * abertura/fechamento da janela cujo horário já passou. Roda dentro do próprio
 * servidor Next (iniciado por instrumentation.ts), dispensando um container de
 * cron — o servidor de produção é um processo único e sempre no ar.
 *
 * A aplicação é idempotente e também acontece preguiçosamente na leitura do
 * semestre (lib/semestre.ts), então uma execução perdida se recupera sozinha.
 */
export function iniciarAgendadorProgramacao() {
  if (iniciado) return;
  iniciado = true;

  const tick = async () => {
    try {
      const n = await aplicarProgramacoesVencidas();
      if (n > 0) console.log(`[agendador] ${n} programação(ões) aplicada(s)`);
    } catch (erro) {
      console.error("[agendador] falha ao aplicar programações:", erro);
    }
    // Mantém `tentativa_acesso` limitada à janela do limite de tentativas;
    // falhar aqui não pode derrubar o resto do tick.
    try {
      await purgarTentativasAntigas();
    } catch (erro) {
      console.error("[agendador] falha ao purgar tentativas de acesso:", erro);
    }
    // Limpa do Garage os PDFs gerados legados (só os assinados são guardados).
    if (Date.now() - ultimaRetencao >= INTERVALO_RETENCAO_MS) {
      ultimaRetencao = Date.now();
      try {
        const n = await expirarPdfsAntigos();
        if (n > 0) console.log(`[agendador] ${n} PDF(s) expirado(s) removido(s)`);
      } catch (erro) {
        console.error("[agendador] falha na retenção de PDFs:", erro);
      }
    }
  };

  void tick(); // uma passada logo na subida
  setInterval(tick, INTERVALO_MS);
}
