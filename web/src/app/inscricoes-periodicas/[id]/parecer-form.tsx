"use client";

import {
  useActionState,
  useEffect,
  useImperativeHandle,
  useState,
} from "react";
import type { StatusSolicitacao } from "@/db/schema";
import { ROTULO_STATUS, STATUS_FINAIS } from "@/lib/solicitacoes";
import {
  concluirENotificar,
  salvarParecer,
  type ParecerFormState,
} from "../actions";
import { NecessidadesEspeciais } from "../necessidades-especiais";
import { classesBotao } from "@/components/botao";

const STATUS = Object.keys(ROTULO_STATUS) as StatusSolicitacao[];

/** Permite ao modal de análise salvar edições pendentes antes de fechar. */
export type ParecerFormHandle = {
  /** Salva como rascunho se status/resposta foram alterados e ainda não
   *  salvos. Retorna `true` se houve alteração salva, `false` se não havia
   *  nada pendente — o modal usa isso para avisar do salvamento automático. */
  salvarPendencias: () => Promise<boolean>;
};

/**
 * Formulário do parecer: "Salvar rascunho" guarda status/resposta sem email;
 * "Concluir e notificar" exige status final e envia o email na hora
 * (a resposta ao discente é opcional).
 */
export function ParecerForm({
  id,
  statusAtual,
  respostaAtual,
  notasAtuais,
  emailDiscente,
  necessidadesEspeciais,
  onConcluido,
  ref,
}: {
  id: string;
  statusAtual: StatusSolicitacao;
  respostaAtual: string;
  notasAtuais: string;
  emailDiscente: string;
  necessidadesEspeciais: boolean;
  /** Chamado após o parecer ser concluído e notificado com sucesso — usado
   *  pelo modal de análise para recarregar os dados e trocar para o resumo. */
  onConcluido?: () => void;
  /** Exposto pelo modal de análise para salvar como rascunho ao fechar. */
  ref?: React.Ref<ParecerFormHandle>;
}) {
  const [salvo, salvarAction, salvando] = useActionState<
    ParecerFormState,
    FormData
  >(salvarParecer, undefined);
  const [concluido, concluirAction, concluindo] = useActionState<
    ParecerFormState,
    FormData
  >(concluirENotificar, undefined);
  const [status, setStatus] = useState<StatusSolicitacao>(statusAtual);
  const [resposta, setResposta] = useState(respostaAtual);
  const [notas, setNotas] = useState(notasAtuais);
  // Auto-expande a seção de notas quando já há conteúdo salvo; o avaliador
  // ainda pode recolher/expandir manualmente depois.
  const [notasAbertas, setNotasAbertas] = useState(notasAtuais.length > 0);
  const sujo =
    status !== statusAtual ||
    resposta !== respostaAtual ||
    notas !== notasAtuais;

  useEffect(() => {
    if (concluido?.ok) onConcluido?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [concluido]);

  useImperativeHandle(
    ref,
    () => ({
      async salvarPendencias() {
        if (!sujo || concluido?.ok) return false;
        const fd = new FormData();
        fd.set("id", id);
        fd.set("status", status);
        fd.set("resposta", resposta);
        fd.set("notasInternas", notas);
        await salvarParecer(undefined, fd);
        return true;
      },
    }),
    [sujo, concluido, id, status, resposta, notas],
  );

  const pending = salvando || concluindo;
  const estado = concluido ?? salvo;
  const statusFinal = STATUS_FINAIS.includes(status);
  // "Recebida" é apenas o estado inicial: uma vez que a solicitação avançou
  // (virou "Em análise" ou um status final), não faz sentido regredir para ele,
  // então some das opções.
  const opcoesStatus = STATUS.filter(
    (st) => st !== "recebida" || statusAtual === "recebida",
  );

  return (
    <form className="space-y-4 text-sm">
      <input type="hidden" name="id" value={id} />

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <label htmlFor="status" className="block font-medium">
            Situação / parecer
          </label>
          <select
            id="status"
            name="status"
            value={status}
            onChange={(e) => setStatus(e.target.value as StatusSolicitacao)}
            className="mt-2 rounded border border-ufsj-gray/40 px-3 py-2"
          >
            {opcoesStatus.map((st) => (
              <option key={st} value={st}>
                {ROTULO_STATUS[st]}
              </option>
            ))}
          </select>
        </div>
        <NecessidadesEspeciais
          solicitacaoId={id}
          marcado={necessidadesEspeciais}
        />
      </div>

      <details
        className="group rounded border border-ufsj-gray/40"
        open={notasAbertas}
        onToggle={(e) => setNotasAbertas(e.currentTarget.open)}
      >
        <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 font-medium marker:content-none">
          <svg
            viewBox="0 0 20 20"
            fill="currentColor"
            className="size-4 text-ufsj-gray transition-transform group-open:rotate-90"
            aria-hidden="true"
          >
            <path d="M7 5l6 5-6 5V5z" />
          </svg>
          Notas da análise{" "}
          <span className="font-normal text-ufsj-gray">
            (internas, não enviadas ao discente)
          </span>
        </summary>
        <div className="px-3 pb-3">
          <p className="text-xs text-ufsj-gray">
            Anotações do avaliador sobre a análise. Servem apenas de referência
            interna e não aparecem no e-mail de parecer.
          </p>
          <textarea
            id="notasInternas"
            name="notasInternas"
            rows={4}
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            className="mt-2 w-full rounded border border-ufsj-gray/40 px-3 py-2"
          />
        </div>
      </details>

      <div>
        <label htmlFor="resposta" className="block font-medium">
          Resposta ao discente{" "}
          <span className="font-normal text-ufsj-gray">(opcional)</span>
        </label>
        <p className="text-xs text-ufsj-gray">
          Se preenchido, este texto é incluído no e-mail enviado ao concluir o
          parecer.
        </p>
        <textarea
          id="resposta"
          name="resposta"
          rows={5}
          value={resposta}
          onChange={(e) => setResposta(e.target.value)}
          className="mt-2 w-full rounded border border-ufsj-gray/40 px-3 py-2"
        />
      </div>

      {estado && (
        <p
          className={
            estado.ok
              ? "rounded border border-emerald-300 bg-emerald-50 px-4 py-3 text-emerald-800"
              : "text-accent"
          }
        >
          {estado.ok ? estado.mensagem : estado.erro}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          formAction={salvarAction}
          disabled={pending}
          className={classesBotao({ tamanho: "md" })}
        >
          {salvando ? "Salvando…" : "Salvar rascunho"}
        </button>
        <button
          type="submit"
          formAction={concluirAction}
          disabled={pending || !statusFinal}
          className={classesBotao({ tamanho: "md" })}
        >
          {concluindo ? "Enviando…" : "Concluir e notificar"}
        </button>
        <span className="text-xs text-ufsj-gray">
          {statusFinal
            ? `Ao concluir, o e-mail de parecer é enviado imediatamente para ${emailDiscente}.`
            : "Escolha um parecer final (deferida, parcialmente deferida ou indeferida) para concluir."}
        </span>
      </div>
    </form>
  );
}
