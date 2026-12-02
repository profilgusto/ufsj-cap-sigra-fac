"use client";

import { EditModeToggle, useResetEditModeOnMount } from "@/components/edit-mode";
import { BarraModoEdicao } from "@/components/barra-modo-edicao";

/**
 * Switch de modo edição na topbar, exibido apenas para quem pode excluir
 * solicitações (papel admin).
 */
export function InscricoesAcoes({ podeEditar }: { podeEditar: boolean }) {
  useResetEditModeOnMount();

  if (!podeEditar) return null;

  return <EditModeToggle />;
}

/** Barra do modo edição, sob a topbar. */
export function BarraEdicaoInscricoes({ podeEditar }: { podeEditar: boolean }) {
  return (
    <BarraModoEdicao
      podeEditar={podeEditar}
      descricao="Use o menu de ações (⋮) de cada solicitação para deletá-la."
    />
  );
}
