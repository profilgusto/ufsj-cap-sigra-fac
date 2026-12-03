import type { StatusFeedback } from "@/db/schema";

/** Rótulo de cada estado de um feedback, na ordem do fluxo. */
export const ROTULO_STATUS: Record<StatusFeedback, string> = {
  recebido: "Recebido",
  em_tratamento: "Em tratamento",
  finalizado: "Finalizado",
};
