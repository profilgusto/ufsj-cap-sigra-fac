/**
 * Carimbo curto de data/hora ("06/08/26 às 13:41"), usado nas marcações
 * discretas da barra do editor — o "Salvo em …" dentro do botão de rascunho e
 * o "Enviado em …" no card de status — e na tarja de plano preliminar do PDF.
 *
 * Sempre formatado no fuso de Brasília: os rótulos aparecem num componente de
 * cliente e o fuso do navegador do docente não deve mudar a hora mostrada.
 */
export function formatarCarimbo(d: Date): string {
  const data = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  }).format(d);
  const hora = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
  return `${data} às ${hora}`;
}
