"use client";

import { useEffect, useState, type ReactNode } from "react";
import { EditModeToggle, useEditMode, useResetEditModeOnMount } from "@/components/edit-mode";
import { BarraModoEdicao, Colapsavel } from "@/components/barra-modo-edicao";
import { Botao, classesBotao } from "@/components/botao";

/**
 * Switch de modo edição na topbar, exibido apenas para quem pode excluir
 * solicitações (papel admin).
 */
export function InscricoesAcoes({ podeEditar }: { podeEditar: boolean }) {
  useResetEditModeOnMount();

  if (!podeEditar) return null;

  return <EditModeToggle />;
}

/**
 * Barra do modo edição, sob a topbar. O botão "Formulário de inscrição" revela
 * e oculta o painel com a situação, a janela e o link do formulário (`formulario`,
 * ausente quando o semestre exibido não é o vigente).
 */
export function BarraEdicaoInscricoes({
  podeEditar,
  formulario,
}: {
  podeEditar: boolean;
  formulario: ReactNode;
}) {
  const [aberto, setAberto] = useState(false);
  const { enabled } = useEditMode();

  // Ao sair do modo edição (por qualquer caminho), o painel também se fecha.
  useEffect(() => {
    if (!enabled) setAberto(false);
  }, [enabled]);

  return (
    <BarraModoEdicao
      podeEditar={podeEditar}
      descricao="Use o menu de ações (⋮) de cada solicitação para deletá-la."
      paineis={
        formulario ? (
          <Colapsavel aberto={aberto}>
            <div className="mx-auto max-w-6xl px-6">
              <hr className="border-ufsj-gray/30" />
              <div className="flex items-center gap-3 pt-2 pb-1.5">
                <h2 className="text-base font-semibold text-ink">
                  Formulário de inscrição
                </h2>
                <div className="ml-auto">
                  <Botao tamanho="xs" onClick={() => setAberto(false)}>
                    Ocultar formulário
                  </Botao>
                </div>
              </div>
              {formulario}
            </div>
          </Colapsavel>
        ) : undefined
      }
    >
      {formulario && (
        <button
          type="button"
          onClick={() => setAberto((a) => !a)}
          aria-expanded={aberto}
          className={classesBotao({
            tom: aberto ? "critico" : "neutro",
            tamanho: "md",
          })}
        >
          Formulário de inscrição
        </button>
      )}
    </BarraModoEdicao>
  );
}
