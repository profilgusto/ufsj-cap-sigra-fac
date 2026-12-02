"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { Botao } from "@/components/botao";
import { PdfPreview } from "@/components/pdf-preview";
import { useToast } from "@/components/toast";
import { baixarPlanoPdf } from "@/lib/baixar-plano-pdf";
import {
  erroDoArquivo,
  formatarTamanho,
  ROTULO_MAX_PLANO_ASSINADO,
} from "@/lib/plano-assinado";
import { coletarParaAssinatura, enviarPlanoAssinado } from "./actions";

/** Ícone de upload (seta saindo de uma bandeja). */
function IconeUpload() {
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
      <path d="M12 15V3" />
      <path d="m7 8 5-5 5 5" />
      <path d="M5 21h14" />
    </svg>
  );
}

/** Ícone de documento com lupa — a pré-visualização do plano gerado. */
function IconeDocumentoLupa() {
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
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h4" />
      <path d="M14 3v5h5" />
      <circle cx="16.5" cy="16.5" r="3.5" />
      <path d="m19 19 2.5 2.5" />
    </svg>
  );
}

/** Ícone de documento com visto — o plano assinado já arquivado. */
function IconeDocumentoOk() {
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
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5" />
      <path d="m9 14 2 2 4-4" />
    </svg>
  );
}

/** O arquivo assinado já arquivado de uma oferta, como chega do servidor. */
export type PlanoAssinadoInfo = {
  nomeOriginal: string;
  tamanhoBytes: number;
  enviadoPor: string;
  /** Já formatado (dd/mm/aaaa) no servidor. */
  enviadoEm: string;
};

/**
 * Célula da coluna "Assinatura" depois da coleta: sem arquivo, o botão sobe o
 * plano assinado; com arquivo, abre a pré-visualização do que está arquivado e
 * — só para a coordenação — oferece a substituição.
 */
export function BotaoPlanoAssinado({
  ofertaId,
  componente,
  assinado,
  podeSubstituir,
}: {
  ofertaId: string;
  componente: string;
  assinado: PlanoAssinadoInfo | null;
  /** A substituição do documento arquivado é restrita à coordenação do curso. */
  podeSubstituir: boolean;
}) {
  const [modalAberto, setModalAberto] = useState(false);
  const [vendo, setVendo] = useState(false);
  const [vendoGerado, setVendoGerado] = useState(false);
  const [coletando, iniciarColeta] = useTransition();
  const { notificar, toast } = useToast();

  /**
   * Coleta a partir da pré-visualização: carimba o status, baixa o PDF oficial
   * e fecha o popup — o toast fica atrás dele, então avisar de portas abertas
   * não seria visto.
   */
  function coletar() {
    iniciarColeta(async () => {
      const r = await coletarParaAssinatura(ofertaId, null, new FormData());
      if (r && "error" in r) {
        notificar(r.error, "erro");
        return;
      }
      setVendoGerado(false);
      baixarPlanoPdf(ofertaId);
      notificar(`Plano de ${componente} coletado para assinatura.`, "sucesso");
    });
  }

  const botaoColetar = (
    <Botao
      tamanho="sm"
      tom="confirmar"
      onClick={coletar}
      disabled={coletando}
      aria-busy={coletando}
    >
      {coletando ? "coletando…" : "Coletar para assinatura"}
    </Botao>
  );

  if (!assinado) {
    return (
      <>
        {/* `w-fit` + `items-stretch`: a coluna encolhe até o botão mais largo e
            os demais acompanham essa largura. */}
        <div className="mx-auto flex w-fit flex-col items-stretch gap-1">
          {/* O PDF oficial já saiu no download da coleta; aqui fica o acesso
              para quem precisar vê-lo de novo (conferência, reimpressão). */}
          <Botao
            tamanho="xs"
            onClick={() => setVendoGerado(true)}
            title="Ver o PDF oficial do plano de ensino"
            className="whitespace-nowrap"
          >
            <IconeDocumentoLupa />
            Ver plano p/ assinatura
          </Botao>
          <Botao
            tamanho="xs"
            tom="confirmar"
            onClick={() => setModalAberto(true)}
            title="Enviar o PDF do plano já assinado para arquivamento"
            className="whitespace-nowrap"
          >
            <IconeUpload />
            Subir plano assinado
          </Botao>
        </div>
        {vendoGerado && (
          <PdfPreview
            ofertaId={ofertaId}
            titulo={`Plano de ensino — ${componente}`}
            acao={botaoColetar}
            onClose={() => setVendoGerado(false)}
          />
        )}
        {modalAberto && (
          <ModalPlanoAssinado
            ofertaId={ofertaId}
            componente={componente}
            substituindo={null}
            onFechar={() => setModalAberto(false)}
            onSucesso={(msg) => notificar(msg, "sucesso")}
            onErro={(msg) => notificar(msg, "erro")}
          />
        )}
        {toast}
      </>
    );
  }

  return (
    <>
      <div className="mx-auto flex w-fit flex-col items-stretch gap-1">
        <Botao
          tamanho="xs"
          onClick={() => setVendo(true)}
          title={`Assinado enviado por ${assinado.enviadoPor} em ${assinado.enviadoEm} — ${assinado.nomeOriginal}`}
          className="whitespace-nowrap"
        >
          <IconeDocumentoOk />
          Ver plano assinado
        </Botao>
        {podeSubstituir && (
          <Botao
            tamanho="xs"
            tom="critico"
            onClick={() => setModalAberto(true)}
            title="Enviar outro PDF no lugar do plano assinado arquivado"
            className="whitespace-nowrap"
          >
            <IconeUpload />
            Substituir plano assinado
          </Botao>
        )}
      </div>
      {vendo && (
        <PdfPreview
          ofertaId={ofertaId}
          arquivo="assinado"
          titulo={`Plano assinado — ${componente}`}
          onClose={() => setVendo(false)}
        />
      )}
      {modalAberto && (
        <ModalPlanoAssinado
          ofertaId={ofertaId}
          componente={componente}
          substituindo={assinado}
          onFechar={() => setModalAberto(false)}
          onSucesso={(msg) => notificar(msg, "sucesso")}
          onErro={(msg) => notificar(msg, "erro")}
        />
      )}
      {toast}
    </>
  );
}

/**
 * Modal de envio do plano assinado: aceita o PDF arrastado para a área
 * tracejada ou escolhido pelo navegador de arquivos do sistema. O limite
 * (PDF, 1 MB) é conferido aqui e de novo na server action — esta checagem só
 * evita a subida inútil.
 */
function ModalPlanoAssinado({
  ofertaId,
  componente,
  substituindo,
  onFechar,
  onSucesso,
  onErro,
}: {
  ofertaId: string;
  componente: string;
  /** Arquivo vigente quando o envio é uma substituição; null no primeiro envio. */
  substituindo: PlanoAssinadoInfo | null;
  onFechar: () => void;
  onSucesso: (mensagem: string) => void;
  onErro: (mensagem: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [sobre, setSobre] = useState(false);
  const [enviando, iniciar] = useTransition();

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !enviando) onFechar();
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [enviando, onFechar]);

  if (typeof document === "undefined") return null;

  function escolher(novo: File | undefined) {
    if (!novo) return;
    const problema = erroDoArquivo(novo);
    setErro(problema);
    setArquivo(problema ? null : novo);
  }

  function abrirNavegadorDeArquivos() {
    // Zera o valor para que reescolher o mesmo arquivo dispare onChange.
    if (inputRef.current) inputRef.current.value = "";
    inputRef.current?.click();
  }

  function enviar() {
    if (!arquivo) return;
    iniciar(async () => {
      const formData = new FormData();
      formData.set("arquivo", arquivo);
      const r = await enviarPlanoAssinado(ofertaId, null, formData);
      if (r && "error" in r) {
        setErro(r.error);
        onErro(r.error);
        return;
      }
      onFechar();
      onSucesso(
        r?.substituido
          ? `Plano assinado de ${componente} substituído.`
          : `Plano assinado de ${componente} arquivado.`,
      );
    });
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ufsj-gray/60 p-4 backdrop-blur-sm"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget && !enviando) onFechar();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-plano-assinado"
        className="w-full max-w-lg rounded-lg border border-ufsj-gray/30 bg-card p-6 text-ink shadow-xl"
      >
        <h2 id="titulo-plano-assinado" className="text-center text-lg font-bold">
          {substituindo ? "Substituir plano assinado" : "Subir plano assinado"}
        </h2>
        <p className="mt-1 text-center text-sm text-ufsj-gray">{componente}</p>

        <p className="mt-4 text-sm leading-relaxed text-ink/80">
          Envie o PDF do plano de ensino <strong>já assinado</strong> pelo
          docente e pela coordenação do curso. Ele fica arquivado no FAC para
          consulta futura.
        </p>

        {substituindo && (
          <p className="mt-3 rounded border border-ufsj-red/50 px-3 py-2 text-sm text-accent">
            O arquivo atual (<em>{substituindo.nomeOriginal}</em>, arquivado em{" "}
            {substituindo.enviadoEm} por {substituindo.enviadoPor}) será
            apagado e substituído. A substituição fica registrada no log de
            atividade do FAC.
          </p>
        )}

        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => escolher(e.target.files?.[0])}
        />

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setSobre(true);
          }}
          onDragLeave={() => setSobre(false)}
          onDrop={(e) => {
            e.preventDefault();
            setSobre(false);
            if (!enviando) escolher(e.dataTransfer.files?.[0]);
          }}
          className={`mt-4 flex flex-col items-center gap-3 rounded-lg border-2 border-dashed px-4 py-8 text-center transition-colors ${
            sobre ? "border-ufsj-red bg-ufsj-red/5" : "border-ufsj-gray/40"
          }`}
        >
          <IconeUpload />
          {arquivo ? (
            <p className="text-sm">
              <span className="font-medium">{arquivo.name}</span>
              <span className="block text-xs text-ufsj-gray">
                {formatarTamanho(arquivo.size)}
              </span>
            </p>
          ) : (
            <p className="text-sm text-ink/80">
              Arraste o PDF assinado para esta área
            </p>
          )}
          <Botao
            tamanho="sm"
            onClick={abrirNavegadorDeArquivos}
            disabled={enviando}
          >
            {arquivo ? "Trocar arquivo" : "Selecionar no computador"}
          </Botao>
          <p className="text-xs text-ufsj-gray">
            Somente arquivos PDF de até {ROTULO_MAX_PLANO_ASSINADO}.
          </p>
        </div>

        {erro && (
          <p className="mt-3 text-sm text-accent" role="alert">
            {erro}
          </p>
        )}

        <div className="mt-6 flex items-center justify-end gap-3">
          <Botao tamanho="md" onClick={onFechar} disabled={enviando}>
            Cancelar
          </Botao>
          <Botao
            tamanho="md"
            tom={substituindo ? "critico" : "confirmar"}
            onClick={enviar}
            disabled={!arquivo || enviando}
            aria-busy={enviando}
          >
            {enviando
              ? "Enviando…"
              : substituindo
                ? "Substituir arquivo"
                : "Enviar plano assinado"}
          </Botao>
        </div>
      </div>
    </div>,
    document.body,
  );
}
