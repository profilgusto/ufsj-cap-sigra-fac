"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { limparProgramacao, programarJanela } from "./actions";
import { classesBotao } from "@/components/botao";
import {
  CalendarioData,
  formatarDataBR,
  lerDataBR,
} from "@/components/calendario-data";

const fmt = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

/** DD/MM/AAAA de hoje, no fuso local. */
function hojeBR() {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getFullYear()}`;
}

/** Máscara progressiva: só dígitos, com separadores nas posições dadas. */
function mascarar(valor: string, formato: "data" | "hora") {
  const d = valor.replace(/\D/g, "").slice(0, formato === "data" ? 8 : 4);
  if (formato === "hora") {
    return d.length > 2 ? `${d.slice(0, 2)}:${d.slice(2)}` : d;
  }
  if (d.length > 4) return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
  if (d.length > 2) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return d;
}

/** Converte "DD/MM/AAAA" + "HH:MM" (24h, fuso local) em Date; null se inválido. */
function lerDataHora(data: string, hora: string): Date | null {
  const d = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(data);
  const h = /^(\d{2}):(\d{2})$/.exec(hora);
  if (!d || !h) return null;
  const [dia, mes, ano, hh, mi] = [d[1], d[2], d[3], h[1], h[2]].map(Number);
  if (hh > 23 || mi > 59) return null;
  const quando = new Date(ano, mes - 1, dia, hh, mi);
  // Rejeita datas inexistentes (ex.: 31/02), que o Date "rola" para o mês seguinte.
  if (
    quando.getFullYear() !== ano ||
    quando.getMonth() !== mes - 1 ||
    quando.getDate() !== dia
  ) {
    return null;
  }
  return quando;
}

/**
 * Campo "DD/MM/AAAA" com máscara; ao clicar/focar, abre um calendário em
 * pt-BR (dias passados desabilitados). Digitar à mão continua funcionando.
 */
function CampoData() {
  const [valor, setValor] = useState(hojeBR);
  const [calAberto, setCalAberto] = useState(false);
  const raizRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!calAberto) return;
    function aoClicarFora(e: MouseEvent) {
      if (!raizRef.current?.contains(e.target as Node)) setCalAberto(false);
    }
    document.addEventListener("mousedown", aoClicarFora);
    return () => document.removeEventListener("mousedown", aoClicarFora);
  }, [calAberto]);

  return (
    <div ref={raizRef} className="relative">
      <input
        id="prog-data"
        name="data"
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="DD/MM/AAAA"
        maxLength={10}
        pattern="\d{2}/\d{2}/\d{4}"
        required
        value={valor}
        onChange={(e) => setValor(mascarar(e.target.value, "data"))}
        onFocus={() => setCalAberto(true)}
        onClick={() => setCalAberto(true)}
        onKeyDown={(e) => {
          // Esc fecha só o calendário, não o formulário inteiro.
          if (e.key === "Escape" && calAberto) {
            e.stopPropagation();
            setCalAberto(false);
          }
        }}
        className="mt-1 w-full rounded border border-ufsj-gray/40 px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ufsj-red/40"
      />
      {calAberto && (
        <div className="absolute left-0 top-full z-10 mt-1 w-full">
          <CalendarioData
            valor={lerDataBR(valor)}
            minimo={new Date()}
            onEscolher={(d) => {
              setValor(formatarDataBR(d));
              setCalAberto(false);
            }}
          />
        </div>
      )}
    </div>
  );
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
  const [erro, setErro] = useState<string | null>(null);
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
    const quando = lerDataHora(data, hora);
    if (!quando || quando.getTime() <= Date.now()) {
      setErro("Informe uma data e um horário futuros válidos.");
      return;
    }
    setErro(null);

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
            <CampoData />
          </div>
          <div>
            <label htmlFor="prog-hora" className="block text-xs font-medium text-ufsj-gray">
              Horário
            </label>
            <input
              id="prog-hora"
              name="hora"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="HH:MM (24h)"
              maxLength={5}
              pattern="\d{2}:\d{2}"
              required
              defaultValue="08:00"
              onChange={(e) => {
                e.currentTarget.value = mascarar(e.currentTarget.value, "hora");
              }}
              className="mt-1 w-full rounded border border-ufsj-gray/40 px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ufsj-red/40"
            />
          </div>
          {erro && <p className="text-xs text-ufsj-red">{erro}</p>}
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
