"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Botao } from "@/components/botao";
import { DicaHover } from "@/components/dica-hover";
import { ModalConfirmacao } from "@/components/modal-confirmacao";
import { useToast } from "@/components/toast";
import { comBasePath } from "@/lib/base-path";
import { coletarLoteParaAssinatura, type ColetaLoteEstado } from "./actions";

/** Ícone de caneta (mesmo traço do chip "Assinatura"). */
function IconeCaneta() {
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
      <path d="M12 19h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z" />
    </svg>
  );
}

/**
 * Baixa o ZIP com os PDFs das ofertas coletadas, sem sair da página — a rota
 * já responde como anexo e o nome do arquivo vem do Content-Disposition.
 */
function baixarZip(cursoSigla: string, semestreId: string, ofertaIds: string[]) {
  const a = document.createElement("a");
  a.href = comBasePath(
    `/api/pdf/lote?curso=${encodeURIComponent(cursoSigla)}&semestreId=${encodeURIComponent(semestreId)}&ofertas=${ofertaIds.join(",")}`,
  );
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/**
 * Botão de coleta em massa do cabeçalho: confirma, carimba os planos como
 * coletados e baixa um ZIP com os PDFs oficiais.
 *
 * Como no envio em massa, o botão visível só abre o diálogo e a confirmação
 * submete o form via `requestSubmit()` — um `type="submit"` que fechasse o
 * diálogo no mesmo clique se desmontaria antes do envio.
 */
function BotaoColetaEmMassa({
  cursoId,
  cursoSigla,
  semestreId,
  ofertaIds,
  quantidade,
  rotulo,
  titulo,
  aviso,
  motivoDesabilitado,
}: {
  cursoId: string;
  /** Sigla do curso — a rota do ZIP a usa, com o semestre, para achar as ofertas. */
  cursoSigla: string;
  semestreId: string;
  /** `null` = todos os validados do semestre (resolvido no servidor). */
  ofertaIds: string[] | null;
  /** Quantos planos a ação deve coletar — zero desabilita o botão. */
  quantidade: number;
  rotulo: string;
  titulo: string;
  aviso: React.ReactNode;
  motivoDesabilitado: string;
}) {
  const [estado, acao, coletando] = useActionState<ColetaLoteEstado, FormData>(
    coletarLoteParaAssinatura.bind(null, cursoId, semestreId, ofertaIds),
    null,
  );
  const [confirmando, setConfirmando] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const { notificar, toast } = useToast();
  // Cada clique produz um objeto de estado novo; o ref garante um download (e
  // um aviso) por resposta, e não a cada render.
  const tratado = useRef<ColetaLoteEstado>(null);

  useEffect(() => {
    if (!estado || estado === tratado.current) return;
    tratado.current = estado;
    if ("error" in estado) {
      notificar(estado.error, "erro");
      return;
    }
    if (estado.ofertaIds.length === 0) {
      notificar("Nenhum plano validado para coletar.", "erro");
      return;
    }
    baixarZip(cursoSigla, semestreId, estado.ofertaIds);
    notificar(
      `${estado.ofertaIds.length} plano(s) coletado(s) para assinatura.`,
      "sucesso",
    );
  }, [estado, cursoSigla, semestreId, notificar]);

  const desabilitado = quantidade === 0;
  const botao = (
    <Botao
      type="button"
      tom="confirmar"
      onClick={() => setConfirmando(true)}
      disabled={coletando || desabilitado}
      aria-busy={coletando}
      className={
        coletando
          ? "disabled:cursor-progress"
          : // Botão desabilitado não dispara eventos de mouse: quem escuta o
            // hover é o <span> da DicaHover em volta.
            "disabled:pointer-events-none"
      }
    >
      {!coletando && <IconeCaneta />}
      {coletando ? "coletando…" : rotulo}
    </Botao>
  );

  return (
    <form ref={formRef} action={acao} className="flex items-center gap-2">
      {desabilitado && !coletando ? (
        <DicaHover aviso={motivoDesabilitado}>{botao}</DicaHover>
      ) : (
        botao
      )}

      {confirmando && (
        <ModalConfirmacao
          titulo={titulo}
          rotuloConfirmar="Confirmar coleta"
          tomConfirmar="confirmar"
          onCancelar={() => setConfirmando(false)}
          onConfirmar={() => {
            formRef.current?.requestSubmit();
            setConfirmando(false);
          }}
        >
          {aviso}
        </ModalConfirmacao>
      )}
      {toast}
    </form>
  );
}

/** Coleta de uma vez todos os planos já validados do semestre exibido. */
export function BotaoColetarTodos({
  cursoId,
  cursoSigla,
  semestreId,
  quantidade,
}: {
  cursoId: string;
  cursoSigla: string;
  semestreId: string;
  /** Planos em "Plano validado" na tela — o mesmo conjunto que a action coleta. */
  quantidade: number;
}) {
  return (
    <BotaoColetaEmMassa
      cursoId={cursoId}
      cursoSigla={cursoSigla}
      semestreId={semestreId}
      ofertaIds={null}
      quantidade={quantidade}
      rotulo={`Coletar todos os planos validados (${quantidade})`}
      titulo={`Coletar os ${quantidade} plano(s) validado(s)?`}
      aviso="Ao continuar, todos os planos de ensino já validados na revisão serão marcados como coletados para assinatura e um ZIP com os PDFs oficiais será baixado. A edição já estava fechada para os docentes e continua assim."
      motivoDesabilitado="Botão desabilitado pois nenhum plano validado está aguardando coleta"
    />
  );
}

/** Coleta os planos marcados na coluna "Seleção". */
export function BotaoColetarSelecionados({
  cursoId,
  cursoSigla,
  semestreId,
  ofertaIds,
}: {
  cursoId: string;
  cursoSigla: string;
  semestreId: string;
  ofertaIds: string[];
}) {
  const quantidade = ofertaIds.length;
  return (
    <BotaoColetaEmMassa
      cursoId={cursoId}
      cursoSigla={cursoSigla}
      semestreId={semestreId}
      ofertaIds={ofertaIds}
      quantidade={quantidade}
      rotulo={`Coletar para assinatura os planos selecionados (${quantidade})`}
      titulo={`Coletar os ${quantidade} plano(s) selecionado(s)?`}
      aviso="Ao continuar, os planos de ensino selecionados serão marcados como coletados para assinatura e um ZIP com os PDFs oficiais será baixado."
      motivoDesabilitado="Botão desabilitado pois nenhum plano validado está selecionado"
    />
  );
}
