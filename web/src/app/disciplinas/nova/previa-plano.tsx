"use client";

import { useEffect, useState } from "react";
import { classesBotao } from "@/components/botao";
import { previsualizarPlanoDisciplina } from "../actions";

/**
 * Prévia do plano de ensino da disciplina em edição, em modal sobreposto com
 * blur no fundo (mesmo padrão das demais prévias de PDF). Gera o PDF no
 * servidor a partir dos valores atuais do formulário — nada é gravado — e o
 * exibe num iframe via URL de blob. Fecha com Esc, clique fora ou ×.
 */
export function PreviaPlano({
  formData,
  titulo,
  onClose,
}: {
  /** Valores do formulário no instante do clique em "Pré-visualizar". */
  formData: FormData;
  titulo: string;
  onClose: () => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [nome, setNome] = useState("Prévia do plano de ensino.pdf");
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let cancelado = false;
    let objeto: string | null = null;
    previsualizarPlanoDisciplina(formData)
      .then((r) => {
        if (cancelado) return;
        if ("error" in r) {
          setErro(r.error);
          return;
        }
        const bytes = Uint8Array.from(atob(r.pdf), (c) => c.charCodeAt(0));
        objeto = URL.createObjectURL(
          new Blob([bytes], { type: "application/pdf" }),
        );
        setNome(r.nome);
        setUrl(objeto);
      })
      .catch(() => {
        if (!cancelado) setErro("Não foi possível gerar a prévia agora.");
      });
    return () => {
      cancelado = true;
      if (objeto) URL.revokeObjectURL(objeto);
    };
  }, [formData]);

  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    }
    document.addEventListener("keydown", aoTeclar, true);
    return () => document.removeEventListener("keydown", aoTeclar, true);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-ufsj-gray/60 p-3 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        className="flex h-full w-full max-w-5xl flex-col rounded-lg bg-card shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 rounded-t-lg border-b border-ufsj-gray/20 px-5 py-3">
          <div className="min-w-0">
            <p className="truncate font-medium">{titulo}</p>
            <p className="truncate text-xs text-ufsj-gray">
              Gerado com os dados atuais do formulário (ainda não salvos).
            </p>
          </div>
          <div className="flex flex-none items-center gap-4">
            {url && (
              <a href={url} download={nome} className={classesBotao()}>
                Baixar PDF
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="text-2xl leading-none text-ufsj-gray hover:text-accent"
            >
              ×
            </button>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-auto rounded-b-lg bg-ufsj-gray/5 p-2">
          {erro ? (
            <p className="m-auto text-sm text-accent">{erro}</p>
          ) : url ? (
            <iframe
              src={url}
              title={titulo}
              className="h-full min-h-0 w-full flex-1 rounded"
            />
          ) : (
            <p className="m-auto text-sm text-ufsj-gray">Gerando prévia…</p>
          )}
        </div>
      </div>
    </div>
  );
}
