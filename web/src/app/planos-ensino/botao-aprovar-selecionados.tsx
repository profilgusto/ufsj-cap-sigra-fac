"use client";

import { useState, useTransition } from "react";
import { Botao } from "@/components/botao";
import { DicaHover } from "@/components/dica-hover";
import { ModalConfirmacao } from "@/components/modal-confirmacao";
import { useToast } from "@/components/toast";
import { aprovarLote } from "./actions";

/** Confirmação + chamada de `aprovarLote`, comum aos dois botões em massa. */
function BotaoAprovacaoEmMassa({
  cursoId,
  semestreId,
  ofertaIds,
  nomes,
  rotulo,
  titulo,
  motivoDesabilitado,
  aoAprovar,
}: {
  cursoId: string;
  semestreId: string;
  /** `null` = todos os validados do semestre (resolvido no servidor). */
  ofertaIds: string[] | null;
  /** Disciplinas dos planos afetados, listadas na confirmação. */
  nomes: string[];
  rotulo: string;
  titulo: string;
  motivoDesabilitado: string;
  /** Chamado depois de aprovar (a tabela limpa a seleção). */
  aoAprovar?: () => void;
}) {
  const [confirmando, setConfirmando] = useState(false);
  const [aprovando, iniciar] = useTransition();
  const { notificar, toast } = useToast();
  const desabilitado = nomes.length === 0;

  function aprovar() {
    setConfirmando(false);
    iniciar(async () => {
      const r = await aprovarLote(cursoId, semestreId, ofertaIds);
      if ("error" in r) {
        notificar(r.error, "erro");
        return;
      }
      aoAprovar?.();
      notificar(
        r.aprovados === 0
          ? "Nenhum plano foi aprovado (eles mudaram de etapa)."
          : `${r.aprovados} plano(s) aprovado(s).`,
        r.aprovados === 0 ? "erro" : "sucesso",
      );
    });
  }

  const botao = (
    <Botao
      type="button"
      tom="confirmar-hover"
      onClick={() => setConfirmando(true)}
      disabled={aprovando || desabilitado}
      aria-busy={aprovando}
      className={
        aprovando ? "disabled:cursor-progress" : "disabled:pointer-events-none"
      }
    >
      {aprovando ? "Aprovando…" : rotulo}
    </Botao>
  );

  return (
    <>
      {desabilitado && !aprovando ? (
        <DicaHover aviso={motivoDesabilitado}>{botao}</DicaHover>
      ) : (
        botao
      )}
      {confirmando && (
        <ModalConfirmacao
          titulo={titulo}
          rotuloConfirmar="Confirmar aprovação"
          tomConfirmar="confirmar"
          itens={nomes}
          onCancelar={() => setConfirmando(false)}
          onConfirmar={aprovar}
        >
          Os planos abaixo serão marcados como aprovados (aprovação em reunião
          de colegiado). A partir daí o PDF oficial de cada um poderá ser
          baixado para assinatura.
        </ModalConfirmacao>
      )}
      {toast}
    </>
  );
}

/** "Aprovar selecionados (x)": os planos validados marcados na tabela. */
export function BotaoAprovarSelecionados({
  cursoId,
  semestreId,
  ofertaIds,
  nomes,
  aoAprovar,
}: {
  cursoId: string;
  semestreId: string;
  ofertaIds: string[];
  nomes: string[];
  aoAprovar: () => void;
}) {
  return (
    <BotaoAprovacaoEmMassa
      cursoId={cursoId}
      semestreId={semestreId}
      ofertaIds={ofertaIds}
      nomes={nomes}
      rotulo={`Aprovar selecionados (${ofertaIds.length})`}
      titulo={`Aprovar ${ofertaIds.length} plano(s) selecionado(s)?`}
      motivoDesabilitado="Selecione um ou mais planos validados na tabela abaixo para habilitar este botão"
      aoAprovar={aoAprovar}
    />
  );
}

/** "Aprovar todos os validados (N)": todo plano validado do semestre. */
export function BotaoAprovarTodos({
  cursoId,
  semestreId,
  nomes,
  aoAprovar,
}: {
  cursoId: string;
  semestreId: string;
  /** Disciplinas de todos os planos validados (o mesmo conjunto que a action aprova). */
  nomes: string[];
  aoAprovar: () => void;
}) {
  return (
    <BotaoAprovacaoEmMassa
      cursoId={cursoId}
      semestreId={semestreId}
      ofertaIds={null}
      nomes={nomes}
      rotulo={`Aprovar todos os validados (${nomes.length})`}
      titulo={`Aprovar os ${nomes.length} plano(s) validado(s)?`}
      motivoDesabilitado="Botão desabilitado pois não há planos validados aguardando aprovação"
      aoAprovar={aoAprovar}
    />
  );
}
