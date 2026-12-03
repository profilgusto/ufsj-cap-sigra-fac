"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Botao } from "@/components/botao";
import { DicaHover } from "@/components/dica-hover";
import { ModalConfirmacao } from "@/components/modal-confirmacao";
import {
  reinicializarSelecionados,
  reinicializarTodosPreenchimentos,
  type ReinicioEstado,
} from "./actions";
import { TabelaDestinatarios, type DestinatarioLink } from "./botoes-envio";

/** Ícone de reinício (seta circular), o mesmo do botão da barra. */
export function IconeReinicio() {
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
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
    </svg>
  );
}

/** Ícone de "reinicializado" (visto) usado no feedback de sucesso. */
function IconeVisto() {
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
      <path d="m20 6-11 11-5-5" />
    </svg>
  );
}

/**
 * Mostra "reinicializado ✓" por alguns segundos sempre que o estado da action
 * volta com sucesso — cada resposta produz um objeto novo, então o efeito
 * dispara a cada clique bem-sucedido. Só há setState no timeout (assíncrono).
 */
function useFlashSucesso(estado: ReinicioEstado): boolean {
  const [dispensado, setDispensado] = useState<ReinicioEstado>(null);
  useEffect(() => {
    if (estado && "ok" in estado && estado !== dispensado) {
      const t = setTimeout(() => setDispensado(estado), 3000);
      return () => clearTimeout(t);
    }
  }, [estado, dispensado]);
  return estado !== null && "ok" in estado && estado !== dispensado;
}

/**
 * Botão de reinicialização em massa do painel "Reinicializar" da barra do modo
 * edição, no mesmo padrão dos botões de envio de link: cinza em repouso, cor só
 * no hover, ícone, quantidade no rótulo e "✓" de sucesso no próprio botão. Por
 * ser destrutiva e irreversível, a ação passa por um modal de confirmação
 * (`avisoFinal` pede uma segunda confirmação, para a ação que vale o semestre
 * inteiro). O botão visível só abre o diálogo; a confirmação final submete o
 * form via `requestSubmit()`, pois um `type="submit"` que fechasse o diálogo no
 * mesmo clique se desmontaria antes do envio.
 */
function BotaoReinicioEmMassa({
  acaoLigada,
  quantidade,
  rotulo,
  titulo,
  texto,
  afetados,
  avisoFinal,
  motivoDesabilitado,
  tomHover,
}: {
  acaoLigada: (
    prev: ReinicioEstado,
    formData: FormData,
  ) => Promise<ReinicioEstado>;
  /** Quantos planos a ação afeta — zero desabilita o botão. */
  quantidade: number;
  rotulo: string;
  titulo: string;
  /** Texto da primeira confirmação, acima da tabela de planos afetados. */
  texto: React.ReactNode;
  /** Planos que serão reinicializados (listados no modal). */
  afetados: DestinatarioLink[];
  /** Se informado, exige uma segunda confirmação com este texto. */
  avisoFinal?: React.ReactNode;
  motivoDesabilitado: string;
  /** Cor que o botão ganha no hover (em repouso é cinza). */
  tomHover: "info-hover" | "alerta-hover";
}) {
  const [estado, acao, reiniciando] = useActionState(acaoLigada, null);
  const sucesso = useFlashSucesso(estado);
  const erro = estado && "error" in estado ? estado.error : null;
  // 0 = fechado; 1 = primeira confirmação; 2 = confirmação final.
  const [etapa, setEtapa] = useState<0 | 1 | 2>(0);
  const formRef = useRef<HTMLFormElement>(null);

  const desabilitado = quantidade === 0;
  const label = reiniciando
    ? "reinicializando…"
    : sucesso
      ? "reinicializado"
      : rotulo;

  const botao = (
    <Botao
      type="button"
      tom={sucesso ? "sucesso" : tomHover}
      onClick={() => setEtapa(1)}
      disabled={reiniciando || desabilitado}
      aria-busy={reiniciando}
      className={
        reiniciando
          ? "disabled:cursor-progress"
          : // Botão desabilitado não dispara eventos de mouse: quem escuta o
            // hover é o <span> da DicaHover em volta.
            "disabled:pointer-events-none"
      }
    >
      {sucesso ? <IconeVisto /> : !reiniciando && <IconeReinicio />}
      {label}
    </Botao>
  );

  const final = etapa === 2 || (etapa === 1 && !avisoFinal);

  return (
    <form ref={formRef} action={acao} className="flex items-center gap-2">
      {desabilitado && !reiniciando ? (
        <DicaHover aviso={motivoDesabilitado}>{botao}</DicaHover>
      ) : (
        botao
      )}
      {erro && <span className="text-sm text-accent">{erro}</span>}

      {etapa > 0 && (
        <ModalConfirmacao
          titulo={titulo}
          rotuloConfirmar={final ? "Sim, reinicializar" : "Reinicializar"}
          onCancelar={() => setEtapa(0)}
          onConfirmar={() => {
            if (!final) {
              setEtapa(2);
              return;
            }
            formRef.current?.requestSubmit();
            setEtapa(0);
          }}
        >
          {etapa === 2 ? (
            avisoFinal
          ) : (
            <TabelaDestinatarios texto={texto} itens={afetados} />
          )}
        </ModalConfirmacao>
      )}
    </form>
  );
}

/** Reinicializa o preenchimento de todos os planos do semestre exibido. */
export function BotaoReinicializarTodos({
  cursoId,
  semestreId,
  quantidade,
  afetados,
}: {
  cursoId: string;
  semestreId: string;
  /** Planos com algum andamento na tela (os que têm o que ser apagado). */
  quantidade: number;
  afetados: DestinatarioLink[];
}) {
  return (
    <BotaoReinicioEmMassa
      tomHover="alerta-hover"
      acaoLigada={reinicializarTodosPreenchimentos.bind(
        null,
        cursoId,
        semestreId,
      )}
      quantidade={quantidade}
      rotulo={`Reinicializar todos os preenchimentos (${quantidade})`}
      titulo={`Reinicializar todos os preenchimentos (${quantidade})?`}
      texto={
        <>
          Reinicializar o preenchimento de <strong>todas as disciplinas</strong>{" "}
          do semestre? Isso apaga o conteúdo digitado pelos docentes e os PDFs
          gerados.
        </>
      }
      afetados={afetados}
      avisoFinal={
        <>
          Tem certeza que deseja reinicializar o processo de preenchimento de{" "}
          <strong>TODOS</strong> os planos de ensino? Esta ação irá{" "}
          <strong>apagar todos os preenchimentos</strong> e é{" "}
          <strong>irreversível</strong>.
        </>
      }
      motivoDesabilitado="Botão desabilitado pois nenhum plano tem preenchimento a reinicializar"
    />
  );
}

/** Reinicializa o preenchimento dos planos marcados na coluna "Seleção". */
export function BotaoReinicializarSelecionados({
  cursoId,
  semestreId,
  ofertaIds,
  afetados,
}: {
  cursoId: string;
  semestreId: string;
  ofertaIds: string[];
  afetados: DestinatarioLink[];
}) {
  const quantidade = ofertaIds.length;
  return (
    <BotaoReinicioEmMassa
      tomHover="info-hover"
      acaoLigada={reinicializarSelecionados.bind(
        null,
        cursoId,
        semestreId,
        ofertaIds,
      )}
      quantidade={quantidade}
      rotulo={`Reinicializar os planos selecionados (${quantidade})`}
      titulo={`Reinicializar o preenchimento de ${quantidade} plano(s)?`}
      texto={
        <>
          Isso apaga o conteúdo digitado pelos docentes e os PDFs gerados dos{" "}
          <strong>{quantidade} plano(s) selecionado(s)</strong>, e é{" "}
          <strong>irreversível</strong>.
        </>
      }
      afetados={afetados}
      motivoDesabilitado="Selecione um ou mais planos de ensino com preenchimento na tabela abaixo para habilitar este botão"
    />
  );
}
