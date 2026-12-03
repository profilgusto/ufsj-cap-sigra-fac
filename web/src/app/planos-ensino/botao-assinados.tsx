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
 * do curso — todos, ou só os das ofertas dadas. Sem `download`: a rota responde
 * como anexo e o nome do arquivo vem do Content-Disposition.
 */
function baixarZipAssinados(
  cursoSigla: string,
  semestreId: string,
  ofertaIds: string[] | null,
) {
  const a = document.createElement("a");
  const filtro = ofertaIds ? `&ofertas=${ofertaIds.join(",")}` : "";
  a.href = comBasePath(
    `/api/pdf/assinados?curso=${encodeURIComponent(cursoSigla)}&semestreId=${encodeURIComponent(semestreId)}${filtro}`,
  );
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/**
 * Botão do modo "Planos Finalizados": baixa o ZIP dos planos assinados
 * arquivados. Só leitura — não altera estado nenhum. Em repouso é cinza; a cor
 * (amarelo = todos, azul = selecionados) só aparece no hover.
 */
function BotaoBaixarFinalizados({
  cursoSigla,
  semestreId,
  ofertaIds,
  quantidade,
  rotulo,
  tomHover,
  motivoDesabilitado,
}: {
  cursoSigla: string;
  semestreId: string;
  /** `null` = todos os finalizados do semestre. */
  ofertaIds: string[] | null;
  /** Planos que entrarão no ZIP — zero desabilita o botão. */
  quantidade: number;
  rotulo: string;
  tomHover: "info-hover" | "alerta-hover";
  motivoDesabilitado: string;
}) {
  const desabilitado = quantidade === 0;
  const botao = (
    <Botao
      type="button"
      tom={tomHover}
      onClick={() => baixarZipAssinados(cursoSigla, semestreId, ofertaIds)}
      disabled={desabilitado}
      // Botão desabilitado não dispara eventos de mouse: quem escuta o hover é
      // o <span> da DicaHover em volta.
      className="disabled:pointer-events-none"
    >
      <IconeDownload />
      {`${rotulo} (${quantidade})`}
    </Botao>
  );

  if (desabilitado) {
    return <DicaHover aviso={motivoDesabilitado}>{botao}</DicaHover>;
  }
  return botao;
}

/** Baixa o ZIP de todos os planos finalizados (assinado arquivado) do semestre. */
export function BotaoBaixarTodosFinalizados({
  cursoSigla,
  semestreId,
  quantidade,
}: {
  cursoSigla: string;
  semestreId: string;
  quantidade: number;
}) {
  return (
    <BotaoBaixarFinalizados
      cursoSigla={cursoSigla}
      semestreId={semestreId}
      ofertaIds={null}
      quantidade={quantidade}
      rotulo="Baixar todos finalizados"
      tomHover="alerta-hover"
      motivoDesabilitado="Botão desabilitado pois nenhum plano assinado foi subido para o FAC neste semestre"
    />
  );
}

/** Baixa o ZIP dos planos finalizados marcados na tabela. */
export function BotaoBaixarFinalizadosSelecionados({
  cursoSigla,
  semestreId,
  ofertaIds,
}: {
  cursoSigla: string;
  semestreId: string;
  ofertaIds: string[];
}) {
  return (
    <BotaoBaixarFinalizados
      cursoSigla={cursoSigla}
      semestreId={semestreId}
      ofertaIds={ofertaIds}
      quantidade={ofertaIds.length}
      rotulo="Baixar finalizados selecionados"
      tomHover="info-hover"
      motivoDesabilitado="Selecione um ou mais planos finalizados na tabela abaixo para habilitar este botão"
    />
  );
}
