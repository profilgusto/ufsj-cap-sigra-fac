/** Fuso oficial de Brasília (sem horário de verão desde 2019). */
export const FUSO_BRASILIA = "America/Sao_Paulo";

const fmtDia = new Intl.DateTimeFormat("en-CA", {
  timeZone: FUSO_BRASILIA,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Data de hoje em Brasília (AAAA-MM-DD), independente do fuso do sistema. */
export function hojeBrasilia(agora: Date = new Date()): string {
  return fmtDia.format(agora);
}
