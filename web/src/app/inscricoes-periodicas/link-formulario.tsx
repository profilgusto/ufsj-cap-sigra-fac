"use client";

import { useState } from "react";
import { comBasePath } from "@/lib/base-path";
import { classesBotao } from "@/components/botao";

const CAMINHO_FORMULARIO = "/inscricao-periodica-formulario";

/** Ações sobre o link público do formulário: copiar e abrir em nova aba. */
export function LinkFormulario() {
  const [copiado, setCopiado] = useState(false);

  async function copiarLink() {
    const url = `${window.location.origin}${comBasePath(CAMINHO_FORMULARIO)}`;
    await navigator.clipboard.writeText(url);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={copiarLink}
        className={classesBotao()}
      >
        {copiado ? "Link copiado!" : "Copiar link do formulário"}
      </button>
      <a
        href={comBasePath(CAMINHO_FORMULARIO)}
        target="_blank"
        rel="noopener noreferrer"
        className={classesBotao({ tamanho: "sm" })}
      >
        Acessar formulário →
      </a>
    </div>
  );
}
