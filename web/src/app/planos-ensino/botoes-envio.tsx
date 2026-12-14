"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Botao } from "@/components/botao";
import { DicaHover } from "@/components/dica-hover";
import { ModalConfirmacao } from "@/components/modal-confirmacao";
import {
  enviarLembretes,
  enviarLinkParaSelecionados,
  enviarLinkParaTodos,
  gerarEnviarLink,
  type EnvioEstado,
} from "./actions";

/**
 * Mostra "enviado ✓" por alguns segundos sempre que o estado da action volta
 * com sucesso — cada novo envio produz um objeto de estado novo, então o efeito
 * dispara a cada clique bem-sucedido.
 */
function useFlashSucesso(estado: EnvioEstado): boolean {
  // Guarda o estado já "consumido" e o dispensa após alguns segundos. Só há
  // setState dentro do timeout (assíncrono), evitando renders em cascata.
  const [dispensado, setDispensado] = useState<EnvioEstado>(null);
  useEffect(() => {
    if (estado && "ok" in estado && estado !== dispensado) {
      const t = setTimeout(() => setDispensado(estado), 3000);
      return () => clearTimeout(t);
    }
  }, [estado, dispensado]);
  return estado !== null && "ok" in estado && estado !== dispensado;
}

const erroDe = (estado: EnvioEstado) =>
  estado && "error" in estado ? estado.error : null;

/** Ícone de envelope (linha) do botão de envio de link. */
function IconeEnvelope() {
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
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </svg>
  );
}

/** Ícone de "enviado" (visto) usado no feedback de sucesso. */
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
 * Botão de gerar/reenviar o link de uma oferta, com feedback de envio.
 *
 * O primeiro envio vai direto; o reenvio confirma antes, num balão junto ao
 * próprio botão (a linha da tabela dá o contexto de qual disciplina é — um
 * modal central obrigaria a repetir isso). Como a confirmação desmontaria o
 * balão no mesmo clique de um `type="submit"`, ela submete o form via
 * `requestSubmit()`, senão o navegador cancelaria a submissão.
 */
export function BotaoEnviarLink({
  ofertaId,
  temToken,
}: {
  ofertaId: string;
  temToken: boolean;
}) {
  const [estado, acao, enviando] = useActionState(
    gerarEnviarLink.bind(null, ofertaId),
    null,
  );
  const sucesso = useFlashSucesso(estado);
  const erro = erroDe(estado);
  const formRef = useRef<HTMLFormElement>(null);
  // O retângulo do botão no momento do clique ancora o balão (e sinaliza que
  // ele está aberto).
  const [ancora, setAncora] = useState<DOMRect | null>(null);

  const label = enviando
    ? "enviando…"
    : sucesso
      ? "enviado"
      : temToken
        ? "reenviar link"
        : "gerar e enviar link";

  return (
    <form ref={formRef} action={acao} className="flex items-center gap-2">
      <Botao
        type={temToken ? "button" : "submit"}
        tamanho="xs"
        tom={sucesso ? "sucesso" : temToken ? "critico" : "neutro"}
        onClick={
          temToken
            ? (e) => setAncora(e.currentTarget.getBoundingClientRect())
            : undefined
        }
        disabled={enviando}
        aria-busy={enviando}
        aria-expanded={temToken ? ancora !== null : undefined}
        // `flex-1`: acompanha a largura que o container da coluna dá ao form,
        // para ficar do mesmo tamanho do "copiar link" logo acima.
        className="flex-1 disabled:cursor-progress"
      >
        {sucesso ? <IconeVisto /> : !enviando && <IconeEnvelope />}
        {label}
      </Botao>
      {erro && <span className="text-xs text-accent">{erro}</span>}

      {ancora && (
        <BalaoConfirmacao
          ancora={ancora}
          titulo="Reenviar o link de preenchimento?"
          onCancelar={() => setAncora(null)}
          onConfirmar={() => {
            formRef.current?.requestSubmit();
            setAncora(null);
          }}
        >
          Um novo link será gerado e enviado por e-mail ao(à) docente desta
          disciplina. O andamento do processo deste plano de ensino não é
          afetado: ele continua exatamente na etapa em que está.
        </BalaoConfirmacao>
      )}
    </form>
  );
}

/**
 * Confirmação junto ao botão que a disparou. Vai para o `<body>` via portal e
 * se posiciona pelo retângulo da âncora — dentro da tabela ele seria cortado
 * pelo `overflow`. Fecha no Esc, no clique fora e ao rolar/redimensionar (mais
 * honesto que reposicionar um balão cuja âncora saiu do lugar).
 */
function BalaoConfirmacao({
  ancora,
  titulo,
  children,
  onCancelar,
  onConfirmar,
}: {
  /** Retângulo do botão que abriu o balão, medido no clique. */
  ancora: DOMRect;
  titulo: string;
  children: React.ReactNode;
  onCancelar: () => void;
  onConfirmar: () => void;
}) {
  const LARGURA = 288; // w-72, em px, para manter o balão dentro da viewport.
  const left = Math.min(
    Math.max(8, ancora.left + ancora.width / 2 - LARGURA / 2),
    window.innerWidth - LARGURA - 8,
  );

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancelar();
    };
    document.addEventListener("keydown", aoTeclar);
    window.addEventListener("scroll", onCancelar, true);
    window.addEventListener("resize", onCancelar);
    return () => {
      document.removeEventListener("keydown", aoTeclar);
      window.removeEventListener("scroll", onCancelar, true);
      window.removeEventListener("resize", onCancelar);
    };
  }, [onCancelar]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <>
      <div className="fixed inset-0 z-[70]" onClick={onCancelar} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        className="fixed z-[71] w-72 rounded-lg border border-ufsj-gray/30 bg-card p-4 text-left text-ink shadow-xl"
        style={{ left, top: ancora.bottom + 8 }}
      >
        <p className="text-sm font-bold text-accent">{titulo}</p>
        <p className="mt-2 text-xs leading-relaxed text-ink/80">{children}</p>
        <div className="mt-4 flex justify-end gap-2">
          <Botao tamanho="xs" onClick={onCancelar}>
            Cancelar
          </Botao>
          <Botao tamanho="xs" tom="critico" onClick={onConfirmar}>
            Reenviar
          </Botao>
        </div>
      </div>
    </>,
    document.body,
  );
}

/**
 * Botão de envio em massa do cabeçalho: confirma antes de disparar os emails.
 * O botão visível só abre o diálogo; a confirmação submete o form via
 * `requestSubmit()` — um `type="submit"` que fechasse o diálogo no mesmo clique
 * se desmontaria antes do envio e o navegador cancelaria a submissão.
 */
function BotaoEnvioEmMassa({
  acaoLigada,
  rotulo,
  titulo,
  aviso,
  desabilitado = false,
  motivoDesabilitado,
  tomHover,
}: {
  /** Cor que o botão ganha no hover (em repouso é cinza). */
  tomHover: "info-hover" | "alerta-hover";
  acaoLigada: (prev: EnvioEstado, formData: FormData) => Promise<EnvioEstado>;
  rotulo: string;
  titulo: string;
  aviso: React.ReactNode;
  desabilitado?: boolean;
  /** Motivo exibido no hover enquanto o botão está desabilitado. */
  motivoDesabilitado?: string;
}) {
  const [estado, acao, enviando] = useActionState(acaoLigada, null);
  const sucesso = useFlashSucesso(estado);
  const erro = erroDe(estado);
  const [confirmando, setConfirmando] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const sucessoOk = sucesso && estado && "ok" in estado;
  const label = enviando
    ? "enviando…"
    : sucessoOk
      ? `${estado.docentes} e-mail(s) enviado(s)`
      : rotulo;

  const botao = (
    <Botao
      type="button"
      tom={sucesso ? "sucesso" : tomHover}
      onClick={() => setConfirmando(true)}
      disabled={enviando || desabilitado}
      aria-busy={enviando}
      title={desabilitado ? motivoDesabilitado : undefined}
      className={
        enviando
          ? "disabled:cursor-progress"
          : // Botão desabilitado não dispara eventos de mouse: quem escuta o
            // hover é o <span> da DicaHover em volta.
            "disabled:pointer-events-none"
      }
    >
      {sucessoOk ? <IconeVisto /> : !enviando && <IconeEnvelope />}
      {label}
    </Botao>
  );

  return (
    <form ref={formRef} action={acao} className="flex items-center gap-2">
      {desabilitado && motivoDesabilitado && !enviando ? (
        <DicaHover aviso={motivoDesabilitado}>{botao}</DicaHover>
      ) : (
        botao
      )}
      {erro && <span className="text-sm text-accent">{erro}</span>}

      {confirmando && (
        <ModalConfirmacao
          titulo={titulo}
          rotuloConfirmar="Confirmar envio"
          onCancelar={() => setConfirmando(false)}
          onConfirmar={() => {
            formRef.current?.requestSubmit();
            setConfirmando(false);
          }}
        >
          {aviso}
        </ModalConfirmacao>
      )}
    </form>
  );
}

/** Plano de ensino e docentes que vão receber o link (para o modal de confirmação). */
export type DestinatarioLink = { disciplina: string; docentes: string[] };

/** Tabela concisa de quem receberá o link, exibida na confirmação do envio. */
export function TabelaDestinatarios({
  texto,
  itens,
}: {
  texto: React.ReactNode;
  itens: DestinatarioLink[];
}) {
  return (
    <div className="space-y-3">
      <p>{texto}</p>
      {itens.length > 0 && (
        <div className="max-h-56 overflow-y-auto rounded border border-ufsj-gray/30">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-card text-ufsj-gray">
              <tr className="border-b border-ufsj-gray/30">
                <th className="px-3 py-1.5 font-semibold">Plano de ensino</th>
                <th className="px-3 py-1.5 font-semibold">Docente(s)</th>
              </tr>
            </thead>
            <tbody>
              {itens.map((d, i) => (
                <tr key={i} className="border-b border-ufsj-gray/15 last:border-0">
                  <td className="px-3 py-1.5">{d.disciplina}</td>
                  <td className="px-3 py-1.5">{d.docentes.join(" · ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** Envia o link às ofertas que ainda aguardam o envio. */
export function BotaoEnviarTodos({
  cursoId,
  semestreId,
  quantidade,
  destinatarios,
}: {
  cursoId: string;
  semestreId: string;
  quantidade: number;
  destinatarios: DestinatarioLink[];
}) {
  return (
    <BotaoEnvioEmMassa
      tomHover="alerta-hover"
      acaoLigada={enviarLinkParaTodos.bind(null, cursoId, semestreId)}
      rotulo={`Enviar link para os faltantes (${quantidade})`}
      titulo={`Enviar link para os faltantes (${quantidade})?`}
      aviso={
        <TabelaDestinatarios
          texto="Ao continuar, um e-mail será disparado aos docentes cujos planos de ensino ainda não tiveram links gerados/enviados."
          itens={destinatarios}
        />
      }
      desabilitado={quantidade === 0}
      motivoDesabilitado="Botão desabilitado pois todas as disciplinas já receberam o link de preenchimento"
    />
  );
}

/** Lembrete (com o link de preenchimento) a quem ainda não submeteu o plano. */
export function BotaoEnviarLembrete({
  cursoId,
  semestreId,
  quantidade,
  destinatarios,
}: {
  cursoId: string;
  semestreId: string;
  quantidade: number;
  destinatarios: DestinatarioLink[];
}) {
  return (
    <BotaoEnvioEmMassa
      tomHover="alerta-hover"
      acaoLigada={enviarLembretes.bind(null, cursoId, semestreId)}
      rotulo="Enviar lembrete"
      titulo={`Enviar lembrete (${quantidade})?`}
      aviso={
        <TabelaDestinatarios
          texto="Ao continuar, um e-mail de lembrete, com o link de preenchimento, será disparado aos docentes cujos planos de ensino já receberam o link e ainda têm submissão pendente (inclusive os devolvidos para revisão). Os links já enviados continuam válidos."
          itens={destinatarios}
        />
      }
      desabilitado={quantidade === 0}
      motivoDesabilitado="Botão desabilitado pois não há planos com link enviado e submissão pendente"
    />
  );
}

/** Envia o link às ofertas marcadas na coluna "Seleção". */
export function BotaoEnviarSelecionados({
  cursoId,
  semestreId,
  ofertaIds,
  destinatarios,
}: {
  cursoId: string;
  semestreId: string;
  ofertaIds: string[];
  destinatarios: DestinatarioLink[];
}) {
  const quantidade = ofertaIds.length;
  return (
    <BotaoEnvioEmMassa
      tomHover="info-hover"
      acaoLigada={enviarLinkParaSelecionados.bind(null, cursoId, semestreId, ofertaIds)}
      rotulo={`Enviar link para selecionados (${quantidade})`}
      titulo={`Enviar link para os ${quantidade} plano(s) selecionado(s)?`}
      aviso={
        <TabelaDestinatarios
          texto="Ao continuar, um e-mail com o link de preenchimento será disparado aos docentes dos planos de ensino selecionados."
          itens={destinatarios}
        />
      }
      desabilitado={quantidade === 0}
      motivoDesabilitado="Selecione uma ou mais planos de ensino na tabela abaixo para habilitar este botão"
    />
  );
}
