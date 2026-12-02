"use client";

import { useState } from "react";
import { Botao } from "@/components/botao";

/** Ícone de elo de corrente — o link em si. */
function IconeElo() {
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
      <path d="M10 13a5 5 0 0 0 7.07 0l2.83-2.83a5 5 0 0 0-7.07-7.07l-1.4 1.4" />
      <path d="M14 11a5 5 0 0 0-7.07 0L4.1 13.83a5 5 0 0 0 7.07 7.07l1.4-1.4" />
    </svg>
  );
}

/** Ícone de "copiado" (visto) usado no feedback de sucesso. */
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

export function CopiarLink({ url, rotulo }: { url: string; rotulo?: string }) {
  const [copiado, setCopiado] = useState(false);
  const texto = rotulo ? `copiar link · ${rotulo}` : "copiar link";
  return (
    <Botao
      tamanho="xs"
      tom={copiado ? "sucesso" : "neutro"}
      onClick={async () => {
        await navigator.clipboard.writeText(url);
        setCopiado(true);
        setTimeout(() => setCopiado(false), 2000);
      }}
      title={url}
    >
      {copiado ? <IconeVisto /> : <IconeElo />}
      {copiado ? "copiado" : texto}
    </Botao>
  );
}
