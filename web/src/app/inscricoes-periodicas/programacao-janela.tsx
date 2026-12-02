"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { limparProgramacao, programarJanela } from "./actions";
import { classesBotao } from "@/components/botao";

const fmt = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

/** yyyy-mm-dd de hoje, no fuso local, para o valor mínimo do seletor. */
function hojeISO() {
  const d = new Date();
  const off = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - off).toISOString().slice(0, 10);
}

/**
 * Programa a abertura/fechamento automático da janela de solicitações para um
 * horário futuro. Mostra a programação vigente e permite limpá-la (com
 * confirmação). O alvo (abrir ou fechar) é definido pelo estado atual da janela.
 */
export function ProgramacaoJanela({
  aberta,
  semestreId,
  programadoEm,
  programadoAbrir,
}: {
  aberta: boolean;
  semestreId: string;
  programadoEm: Date | null;
  programadoAbrir: boolean | null;
}) {
  const [aberto, setAberto] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [pending, startTransition] = useTransition();
  const raizRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    function aoClicarFora(e: MouseEvent) {
      if (!raizRef.current?.contains(e.target as Node)) setAberto(false);
    }
    function aoTeclar(e: KeyboardEvent) {
      if (e.key === "Escape") setAberto(false);
    }
    document.addEventListener("mousedown", aoClicarFora);
    document.addEventListener("keydown", aoTeclar);
    return () => {
      document.removeEventListener("mousedown", aoClicarFora);
      document.removeEventListener("keydown", aoTeclar);
    };
  }, [aberto]);

  const titulo = aberta ? "Programar fechamento" : "Programar abertura";

  function definir(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = (form.elements.namedItem("data") as HTMLInputElement).value;
    const hora = (form.elements.namedItem("hora") as HTMLInputElement).value;
    if (!data || !hora) return;
    const quando = new Date(`${data}T${hora}`);
    if (Number.isNaN(quando.getTime()) || quando.getTime() <= Date.now()) return;

    const fd = new FormData();
    fd.set("quando", quando.toISOString());
    startTransition(async () => {
      await programarJanela(semestreId, fd);
      setAberto(false);
    });
  }

  return (
    <div ref={raizRef} className="relative flex w-52 flex-none flex-col items-center gap-1.5">
      <span className="text-xs font-medium uppercase tracking-wide text-ufsj-gray">
        {titulo}
      </span>

      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={aberto}
        className={classesBotao()}
      >
        Programar
      </button>

      {aberto && (
        <form
          onSubmit={definir}
          className="absolute top-full z-50 mt-2 w-64 space-y-3 rounded-lg border border-ufsj-gray/30 bg-card p-4 text-left shadow-lg"
        >
          <div>
            <label htmlFor="prog-data" className="block text-xs font-medium text-ufsj-gray">
              Data
            </label>
            <input
              id="prog-data"
              name="data"
              type="date"
              required
              min={hojeISO()}
              defaultValue={hojeISO()}
              className="mt-1 w-full rounded border border-ufsj-gray/40 px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ufsj-red/40"
            />
          </div>
          <div>
            <label htmlFor="prog-hora" className="block text-xs font-medium text-ufsj-gray">
              Horário
            </label>
            <input
              id="prog-hora"
              name="hora"
              type="time"
              required
              defaultValue="08:00"
              className="mt-1 w-full rounded border border-ufsj-gray/40 px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ufsj-red/40"
            />
          </div>
          <button
            type="submit"
            disabled={pending}
            className={classesBotao({ tamanho: "sm", className: "w-full" })}
          >
            {pending ? "…" : "Definir"}
          </button>
        </form>
      )}

      {programadoEm ? (
        <div className="flex flex-col items-center gap-1 text-center">
          <p className="text-xs text-ink">
            Programado para{" "}
            <strong>{programadoAbrir ? "abrir" : "fechar"}</strong> em{" "}
            {fmt.format(programadoEm)}
          </p>
          {confirmando ? (
            <span className="flex items-center gap-2 text-xs">
              <span className="text-ufsj-gray">Limpar?</span>
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    await limparProgramacao(semestreId);
                    setConfirmando(false);
                  })
                }
                className={classesBotao({ tom: "critico", tamanho: "xs" })}
              >
                {pending ? "…" : "Confirmar"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmando(false)}
                className={classesBotao({ tamanho: "xs" })}
              >
                Cancelar
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmando(true)}
              className="text-xs text-ufsj-red underline hover:opacity-80"
            >
              Limpar programação
            </button>
          )}
        </div>
      ) : (
        <p className="text-xs text-ufsj-gray">Não há programação ativa</p>
      )}
    </div>
  );
}
