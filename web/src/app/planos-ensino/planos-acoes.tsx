"use client";

import { EditModeToggle, useResetEditModeOnMount } from "@/components/edit-mode";
import { BarraModoEdicao } from "@/components/barra-modo-edicao";

/**
 * Switch "Modo edição" na topbar. Quando ligado, a tabela revela a coluna
 * "Opções" (menu kebab por linha). Apenas a coordenação do curso e o admin veem
 * o switch; os demais nem sabem que ele existe.
 */
export function PlanosAcoes({ podeEditar }: { podeEditar: boolean }) {
  useResetEditModeOnMount();

  if (!podeEditar) return null;

  return <EditModeToggle />;
}

/** Barra do modo edição, sob a topbar. */
export function BarraEdicaoPlanos({ podeEditar }: { podeEditar: boolean }) {
  return (
    <BarraModoEdicao
      podeEditar={podeEditar}
      descricao="Use o menu de opções (⋮) de cada linha da tabela."
    />
  );
}
