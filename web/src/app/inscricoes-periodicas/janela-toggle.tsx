"use client";

import { useTransition } from "react";
import { alternarJanela } from "./actions";

/** Toggle ON/OFF para habilitar/desabilitar o formulário de inscrição. */
export function JanelaToggle({
  aberta,
  semestreId,
}: {
  aberta: boolean;
  semestreId: string;
}) {
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      role="switch"
      aria-checked={aberta}
      aria-label="Habilitar formulário de inscrição"
      disabled={pending}
      onClick={() => startTransition(async () => alternarJanela(semestreId))}
      className={`relative inline-flex h-6 w-11 flex-none items-center rounded-full transition-colors disabled:opacity-50 ${
        aberta ? "bg-emerald-500" : "bg-ufsj-gray/40"
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
          aberta ? "translate-x-6" : "translate-x-1"
        }`}
      />
    </button>
  );
}
