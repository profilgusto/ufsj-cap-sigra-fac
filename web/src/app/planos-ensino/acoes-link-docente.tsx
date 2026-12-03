"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DicaHover } from "@/components/dica-hover";
import { ModalConfirmacao } from "@/components/modal-confirmacao";
import { useToast } from "@/components/toast";
import { enviarLinkParaDocente, type EnvioEstado } from "./actions";

/** Botão-ícone discreto: sem borda em repouso, realce no hover. */
const CLASSE_ICONE =
  "grid h-7 w-7 place-items-center rounded-md text-ufsj-gray transition-colors enabled:hover:bg-ufsj-gray/10 enabled:hover:text-accent disabled:pointer-events-none disabled:opacity-40";

function Icone({ children }: { children: React.ReactNode }) {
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
      {children}
    </svg>
  );
}

function IconeCopiar() {
  return (
    <Icone>
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
    </Icone>
  );
}

function IconeEmail() {
  return (
    <Icone>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </Icone>
  );
}

function IconeVisto() {
  return (
    <Icone>
      <path d="m20 6-11 11-5-5" />
    </Icone>
  );
}

/**
 * Par de botões-ícone de um docente na coluna de link do modo "Link
 * Preenchimento": copiar o link de preenchimento e enviá-lo (ou reenviá-lo)
 * por e-mail. Cada botão mostra, junto ao cursor, o nome da sua função.
 *
 * O envio abre um diálogo central de confirmação (com blur no fundo); se o
 * docente já tem link ativo, o texto avisa que ele já recebeu e pergunta se
 * deve mesmo reenviar. O diálogo vai para o `<body>` por portal: assim cliques
 * nele não são tomados como cliques na linha (que seleciona/desmarca).
 */
export function AcoesLinkDocente({
  ofertaId,
  professorId,
  nome,
  disciplina,
  url,
  mostrarNome,
}: {
  ofertaId: string;
  professorId: string;
  nome: string;
  disciplina: string;
  /** Link ativo do docente; null = ainda não foi gerado/enviado. */
  url: string | null;
  /** Mostra o nome do docente ao lado dos botões (oferta com vários docentes). */
  mostrarNome: boolean;
}) {
  const jaRecebeu = url !== null;
  const [copiado, setCopiado] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [estado, acao, enviando] = useActionState<EnvioEstado, FormData>(
    enviarLinkParaDocente.bind(null, ofertaId, professorId),
    null,
  );
  const { notificar, toast } = useToast();
  // Cada envio produz um estado novo; o ref garante um aviso por resposta.
  const tratado = useRef<EnvioEstado>(null);

  useEffect(() => {
    if (!estado || estado === tratado.current) return;
    tratado.current = estado;
    if ("error" in estado) notificar(estado.error, "erro");
    else notificar(`Link enviado por e-mail para ${nome}.`, "sucesso");
  }, [estado, nome, notificar]);

  useEffect(() => {
    if (!copiado) return;
    const t = setTimeout(() => setCopiado(false), 2000);
    return () => clearTimeout(t);
  }, [copiado]);

  const primeiroNome = nome.split(" ")[0];

  return (
    <div className="flex items-center justify-center gap-1">
      {mostrarNome && (
        <span className="mr-1 text-xs text-ufsj-gray">{primeiroNome}</span>
      )}

      <DicaHover
        className={jaRecebeu ? "inline-flex" : "inline-flex cursor-not-allowed"}
        aviso={
          copiado
            ? "Link copiado"
            : jaRecebeu
              ? "Copiar link de preenchimento"
              : "Copiar link de preenchimento (indisponível: o link ainda não foi gerado)"
        }
      >
        <button
          type="button"
          disabled={!jaRecebeu}
          aria-label={`Copiar link de preenchimento de ${nome}`}
          onClick={async () => {
            if (!url) return;
            await navigator.clipboard.writeText(url);
            setCopiado(true);
          }}
          className={CLASSE_ICONE}
        >
          {copiado ? <IconeVisto /> : <IconeCopiar />}
        </button>
      </DicaHover>

      <form ref={formRef} action={acao} className="inline-flex">
        <DicaHover
          className="inline-flex"
          aviso={
            enviando
              ? "Enviando…"
              : jaRecebeu
                ? "Reenviar link por e-mail"
                : "Enviar link por e-mail"
          }
        >
          <button
            type="button"
            disabled={enviando}
            aria-busy={enviando}
            aria-label={`${jaRecebeu ? "Reenviar" : "Enviar"} link por e-mail para ${nome}`}
            onClick={() => setConfirmando(true)}
            className={`${CLASSE_ICONE} ${enviando ? "disabled:cursor-progress" : ""}`}
          >
            <IconeEmail />
          </button>
        </DicaHover>
      </form>

      {confirmando &&
        createPortal(
          <ModalConfirmacao
            titulo={
              jaRecebeu
                ? "Reenviar o link de preenchimento?"
                : "Enviar o link de preenchimento?"
            }
            rotuloConfirmar={jaRecebeu ? "Reenviar" : "Enviar"}
            tomConfirmar={jaRecebeu ? "critico" : "confirmar"}
            onCancelar={() => setConfirmando(false)}
            onConfirmar={() => {
              formRef.current?.requestSubmit();
              setConfirmando(false);
            }}
          >
            {jaRecebeu ? (
              <>
                <strong>{nome}</strong> já recebeu o link de preenchimento de{" "}
                <strong>{disciplina}</strong>. Deseja mesmo reenviar? Um novo
                link será gerado e enviado por e-mail.
              </>
            ) : (
              <>
                Um link de preenchimento de <strong>{disciplina}</strong> será
                gerado e enviado por e-mail para <strong>{nome}</strong>.
              </>
            )}
          </ModalConfirmacao>,
          document.body,
        )}
      {toast}
    </div>
  );
}
