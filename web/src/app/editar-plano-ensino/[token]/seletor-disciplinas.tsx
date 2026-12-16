"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { StatusOferta } from "@/db/schema";
import type { OfertaDoDocente } from "@/lib/oferta";
import { useAlteracoes } from "./alteracoes";
import { classesBotao } from "@/components/botao";
import { chamarAtencao } from "@/components/guarda-alteracoes";

/** Situação do plano na visão do docente (a da coordenação vive em plano-status.ts). */
export function rotuloStatus(status: StatusOferta): string {
  switch (status) {
    case "aguardando_link":
      return "não iniciado";
    case "link_enviado":
      return "link enviado";
    case "link_aberto":
    case "em_preenchimento":
      return "primeiro preenchimento";
    case "aguardando_revisao":
      return "aguardando análise";
    case "em_revisao":
      return "ajustes solicitados";
    case "finalizado":
    case "aprovado":
    case "coletado_assinatura":
      return "finalizado";
  }
}

function ChevronBaixo() {
  return (
    <svg
      width={14}
      height={14}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M4 6 8 10 12 6" />
    </svg>
  );
}

/**
 * Card com a disciplina em edição, no primeiro slot da barra fixa. Quando o
 * docente tem mais de um plano no semestre, o card abre uma lista para chavear
 * entre eles; com um só, fica estático (não há para onde ir).
 *
 * Como o rascunho só existe no servidor depois de "Salvar rascunho", sair da
 * página descarta o que estiver no editor: com alterações pendentes, a troca
 * passa por uma confirmação.
 */
export function SeletorDisciplinas({
  disciplinas,
  ofertaAtual,
}: {
  disciplinas: OfertaDoDocente[];
  ofertaAtual: string;
}) {
  const router = useRouter();
  const { sujo } = useAlteracoes();
  const [pendente, setPendente] = useState<OfertaDoDocente | null>(null);
  const [aberto, setAberto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const atual = disciplinas.find((d) => d.ofertaId === ofertaAtual);
  const multiplas = disciplinas.length > 1;

  // Fecha a lista ao clicar fora ou apertar Esc.
  useEffect(() => {
    if (!aberto) return;
    function aoClicarFora(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setAberto(false);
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

  function irPara(destino: OfertaDoDocente) {
    router.push(`/editar-plano-ensino/${destino.token}`);
  }

  // Ficou na disciplina com edições não salvas: chama atenção para "Salvar rascunho".
  function cancelarTroca() {
    setPendente(null);
    chamarAtencao();
  }

  function escolher(destino: OfertaDoDocente) {
    setAberto(false);
    if (destino.ofertaId === ofertaAtual) return;
    // Sem pendências vai direto; com edições não salvas, confirma antes.
    if (sujo) setPendente(destino);
    else irPara(destino);
  }

  const titulo = `Suas discipl. neste semestre (${disciplinas.length})`;
  const classeCard =
    "flex h-full w-full flex-col rounded-lg border bg-ufsj-gray/5 px-3 py-1.5 text-left";

  return (
    <div ref={ref} className="relative h-full" data-tour="seletor">
      {multiplas ? (
        <button
          type="button"
          onClick={() => setAberto((v) => !v)}
          aria-haspopup="listbox"
          aria-expanded={aberto}
          className={`${classeCard} cursor-pointer border-ufsj-red/30 transition-colors hover:border-ufsj-red/60 hover:bg-ufsj-red/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-ufsj-red/40`}
        >
          <span className="text-[10px] font-medium uppercase tracking-wide text-ufsj-gray">
            {titulo}
          </span>
          <span className="mt-0.5 flex items-center gap-1.5 text-sm text-ink">
            <span className="min-w-0 flex-1 truncate">{atual?.disciplina}</span>
            <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-accent">
              Trocar
            </span>
            <span className={`shrink-0 text-accent transition-transform ${aberto ? "rotate-180" : ""}`}>
              <ChevronBaixo />
            </span>
          </span>
        </button>
      ) : (
        <div className={`${classeCard} border-ufsj-gray/20`}>
          <span className="text-[10px] font-medium uppercase tracking-wide text-ufsj-gray">
            {titulo}
          </span>
          <span className="mt-0.5 truncate text-sm text-ink">{atual?.disciplina}</span>
        </div>
      )}

      {aberto && (
        <ul
          role="listbox"
          className="absolute inset-x-0 top-full z-40 mt-1 max-h-72 overflow-auto rounded-lg border border-ufsj-gray/30 bg-card py-1 text-sm shadow-lg"
        >
          {disciplinas.map((d) => (
            <li key={d.ofertaId}>
              <button
                type="button"
                role="option"
                aria-selected={d.ofertaId === ofertaAtual}
                onClick={() => escolher(d)}
                className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-ufsj-gray/10 ${
                  d.ofertaId === ofertaAtual ? "font-medium text-accent" : "text-ink"
                }`}
              >
                <span className="min-w-0 flex-1 truncate">{d.disciplina}</span>
                <span className="shrink-0 text-xs text-ufsj-gray">
                  {rotuloStatus(d.status)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {pendente && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ufsj-gray/40 p-4 backdrop-blur-sm"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) cancelarTroca();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-trocar-disciplina"
            className="w-full max-w-lg rounded-lg border border-ufsj-gray/30 bg-card p-6 text-ink shadow-xl"
          >
            <h2
              id="titulo-trocar-disciplina"
              className="text-lg font-bold text-accent"
            >
              Ir para outra disciplina?
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-ink/80">
              Você tem alterações que ainda <strong>não foram salvas em
              rascunho</strong> neste plano. Se abrir{" "}
              <strong>{pendente.disciplina}</strong> agora, tudo o que não foi
              salvo <strong>será descartado</strong>.
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button
                type="button"
                onClick={() => cancelarTroca()}
                className={classesBotao({ tamanho: "md" })}
              >
                Continuar nesta disciplina
              </button>
              <button
                type="button"
                onClick={() => irPara(pendente)}
                className={classesBotao({ tamanho: "md" })}
              >
                Descartar e ir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
