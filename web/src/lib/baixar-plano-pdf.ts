import { comBasePath } from "@/lib/base-path";

/**
 * Dispara o download do PDF do plano sem sair da página. Sem o atributo
 * `download`: a rota já responde como anexo e o nome do arquivo vem do
 * Content-Disposition.
 */
export function baixarPlanoPdf(ofertaId: string) {
  const a = document.createElement("a");
  a.href = comBasePath(`/api/pdf/oferta/${ofertaId}`);
  document.body.appendChild(a);
  a.click();
  a.remove();
}
