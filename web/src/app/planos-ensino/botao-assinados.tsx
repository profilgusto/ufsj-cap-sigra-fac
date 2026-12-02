"use client";

import { Botao } from "@/components/botao";
import { DicaHover } from "@/components/dica-hover";
import { comBasePath } from "@/lib/base-path";

/** Ícone de download (seta entrando numa bandeja). */
function IconeDownload() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 3v12" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 21h14" />
    </svg>
  );
}

/**
 * Baixa, num único ZIP, os PDFs assinados já arquivados no FAC para o semestre
 * ativo do curso. Sem `download`: a rota responde como anexo e o nome do
 * arquivo vem do Content-Disposition.
 */
function baixarZipAssinados(cursoSigla: string, semestreId: string) {
  const a = document.createElement("a");
  a.href = comBasePath(
    `/api/pdf/assinados?curso=${encodeURIComponent(cursoSigla)}&semestreId=${encodeURIComponent(semestreId)}`,
  );
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/**
 * Botão do cabeçalho do modo "Assinatura": baixa de uma vez todos os planos
 * assinados que já foram subidos para o FAC. Não altera estado nenhum — é só
 * leitura do que está arquivado.
 */
export function BotaoBaixarAssinados({
  cursoSigla,
  semestreId,
  quantidade,
}: {
  cursoSigla: string;
  semestreId: string;
  /** Planos com arquivo assinado arquivado — zero desabilita o botão. */
  quantidade: number;
}) {
  const desabilitado = quantidade === 0;
  const botao = (
    <Botao
      type="button"
      onClick={() => baixarZipAssinados(cursoSigla, semestreId)}
      disabled={desabilitado}
      // Botão desabilitado não dispara eventos de mouse: quem escuta o hover é
      // o <span> da DicaHover em volta.
      className="disabled:pointer-events-none"
    >
      <IconeDownload />
      {`Baixar planos assinados (${quantidade})`}
    </Botao>
  );

  if (desabilitado) {
    return (
      <DicaHover aviso="Botão desabilitado pois nenhum plano assinado foi subido para o FAC neste semestre">
        {botao}
      </DicaHover>
    );
  }
  return botao;
}
