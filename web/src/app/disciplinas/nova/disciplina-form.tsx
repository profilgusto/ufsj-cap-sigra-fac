"use client";

import { useActionState, useRef, useState } from "react";
import Link from "next/link";
import type { ReferenciaBibliografica } from "@/db/schema";
import { criarDisciplina, type DisciplinaFormState } from "../actions";
import { ChipSelect } from "./chip-select";
import { BibliografiaEditor } from "./bibliografia-editor";
import { classesBotao } from "@/components/botao";
import { PreviaPlano } from "./previa-plano";
import { ConfirmarSaida } from "@/components/confirmar-saida";
import {
  PERIODO_OPTATIVA,
  periodoDaDisciplina,
} from "@/lib/disciplina-optativa";

type PpcOption = { id: string; ano: number; rotulo: string };

/** Disciplina candidata a equivalente (para o chip-select do outro currículo). */
export type EquivalenciaOpcao = { id: string; nome: string; ppcId: string };

/** Valores iniciais para pré-preencher o formulário no modo edição. */
export type DisciplinaDefaults = {
  ppcId: string;
  componenteCurricular: string;
  natureza: string;
  periodo: string;
  unidadeAcademica: string[];
  grau: string;
  turno: string;
  codigoSigaa: string;
  chTeorica: string;
  chPratica: string;
  preRequisito: string[];
  correquisito: string[];
  /** Ids das disciplinas equivalentes (no outro currículo). */
  equivalentes: string[];
  ementa: string;
  objetivos: string;
  bibliografiaBasica: ReferenciaBibliografica[];
  bibliografiaComplementar: ReferenciaBibliografica[];
};

type Acao = (
  prev: DisciplinaFormState,
  formData: FormData,
) => Promise<DisciplinaFormState>;

const inputCls =
  "w-full rounded border border-ufsj-gray/40 px-3 py-2 normal-case text-ink";
// Textos longos: mesma tipografia do editor de bibliografia (cor e tamanho do corpo).
const textareaCls = `${inputCls} resize-y text-sm font-normal text-ink`;
const labelCls =
  "flex flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-ufsj-gray";

const PERIODOS = [
  "1º",
  "2º",
  "3º",
  "4º",
  "5º",
  "6º",
  "7º",
  "8º",
  "9º",
  "10º",
  "Optativa",
];
const GRAUS = ["Bacharelado", "Licenciatura", "Tecnólogo"];
const TURNOS = [
  "Noturno/Integral",
  "Integral",
  "Noturno",
  "Diurno",
  "Matutino",
  "Vespertino",
];

function Campo({
  rotulo,
  children,
}: {
  rotulo: string;
  children: React.ReactNode;
}) {
  return (
    <label className={labelCls}>
      {rotulo}
      {children}
    </label>
  );
}

/**
 * Igual ao Campo, mas com <div> em vez de <label>. Necessário para o editor de
 * bibliografia: dentro de um <label>, clicar redireciona o foco para o
 * "control" do label (o botão B), tirando o foco do contentEditable.
 */
function CampoBloco({
  rotulo,
  children,
}: {
  rotulo: string;
  children: React.ReactNode;
}) {
  return (
    <div className={labelCls}>
      <span>{rotulo}</span>
      {children}
    </div>
  );
}

export function DisciplinaForm({
  ppcs,
  ppcSelecionado,
  unidades,
  equivalenciaOpcoes = [],
  onSubmit = criarDisciplina,
  defaults,
  submitLabel = "Cadastrar disciplina",
  savingLabel = "Salvando…",
  onCancel,
}: {
  ppcs: PpcOption[];
  ppcSelecionado: string | undefined;
  unidades: string[];
  /**
   * Disciplinas do curso (todos os PPCs dele): candidatas a equivalente (outro
   * PPC) e a pré/correquisito (mesmo PPC).
   */
  equivalenciaOpcoes?: EquivalenciaOpcao[];
  onSubmit?: Acao;
  defaults?: DisciplinaDefaults;
  submitLabel?: string;
  savingLabel?: string;
  /** Quando informado, "Cancelar" chama este callback em vez de navegar. */
  onCancel?: () => void;
}) {
  const [state, action, pending] = useActionState(onSubmit, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  const voltarRef = useRef<HTMLInputElement>(null);
  // Valores do formulário capturados ao pedir a prévia do plano de ensino.
  const [previa, setPrevia] = useState<FormData | null>(null);
  const [natureza, setNatureza] = useState(defaults?.natureza ?? "Optativa");
  const [periodo, setPeriodo] = useState(
    periodoDaDisciplina(
      defaults?.natureza ?? "Optativa",
      defaults?.periodo ?? PERIODO_OPTATIVA,
    ),
  );
  // O PPC é controlado para filtrar os equivalentes ao currículo oposto.
  const [ppcId, setPpcId] = useState(
    defaults?.ppcId ?? ppcSelecionado ?? ppcs.at(-1)?.id ?? "",
  );

  // Pré/correquisitos são sempre do mesmo PPC (e, portanto, do mesmo curso):
  // sugere só as disciplinas do PPC selecionado, sem a própria disciplina.
  const mesmoPpcOriginal = defaults?.ppcId === ppcId;
  const nomesRequisito = [
    ...new Set(
      equivalenciaOpcoes
        .filter(
          (o) =>
            o.ppcId === ppcId &&
            !(mesmoPpcOriginal && o.nome === defaults?.componenteCurricular),
        )
        .map((o) => o.nome),
    ),
  ];

  // Equivalentes só fazem sentido no OUTRO currículo: filtra o PPC selecionado.
  const opcoesEquivalentes = equivalenciaOpcoes
    .filter((o) => o.ppcId !== ppcId)
    .map((o) => ({ value: o.id, label: o.nome }));

  return (
    <form ref={formRef} action={action} className="space-y-8">
      <fieldset className="grid grid-cols-1 gap-4 rounded-lg border border-ufsj-gray/30 bg-card p-6 shadow-sm sm:grid-cols-2">
        <Campo rotulo="Componente curricular *">
          <input
            name="componenteCurricular"
            required
            defaultValue={defaults?.componenteCurricular}
            placeholder="Ex.: Robótica Móvel"
            className={inputCls}
          />
        </Campo>
        <Campo rotulo="PPC (currículo) *">
          <select
            name="ppcId"
            required
            value={ppcId}
            onChange={(e) => setPpcId(e.target.value)}
            className={inputCls}
          >
            {ppcs.map((p) => (
              <option key={p.id} value={p.id}>
                PPC {p.ano} — {p.rotulo}
              </option>
            ))}
          </select>
        </Campo>

        <Campo rotulo="Natureza *">
          <select
            name="natureza"
            required
            value={natureza}
            onChange={(e) => {
              const nova = e.target.value;
              setNatureza(nova);
              // Optativa não tem período: grava "-" automaticamente.
              // Obrigatória precisa de um período numérico: sai do "-".
              setPeriodo(
                nova === "Optativa"
                  ? PERIODO_OPTATIVA
                  : /^\d/.test(periodo)
                    ? periodo
                    : "1º",
              );
            }}
            className={inputCls}
          >
            <option value="Optativa">Optativa</option>
            <option value="Obrigatória">Obrigatória</option>
          </select>
        </Campo>
        <Campo rotulo="Período *">
          <select
            name="periodo"
            required
            value={periodo}
            onChange={(e) => setPeriodo(e.target.value)}
            className={inputCls}
          >
            {natureza === "Optativa" ? (
              // Optativa não tem período: o valor gravado é "-" (o servidor
              // também força, independentemente do que vier do formulário).
              <option value={PERIODO_OPTATIVA}>-</option>
            ) : (
              PERIODOS.filter((p) => /^\d/.test(p)).map((p) => (
                <option key={p} value={p}>
                  {p} período
                </option>
              ))
            )}
          </select>
        </Campo>

        <Campo rotulo="Unidade acadêmica *">
          <ChipSelect
            name="unidadeAcademica"
            options={unidades}
            defaultValues={
              defaults?.unidadeAcademica ??
              (unidades.includes("DTECH") ? ["DTECH"] : [])
            }
            required
            placeholder="Digite para buscar (ex.: DTECH)"
            className={inputCls}
          />
        </Campo>
        <Campo rotulo="Grau *">
          <select
            name="grau"
            required
            defaultValue={defaults?.grau ?? "Bacharelado"}
            className={inputCls}
          >
            {GRAUS.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </Campo>

        <Campo rotulo="Turno">
          <select
            name="turno"
            defaultValue={defaults?.turno ?? ""}
            className={inputCls}
          >
            <option value="">— não especificado</option>
            {TURNOS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="Código SIGAA">
          <input
            name="codigoSigaa"
            defaultValue={defaults?.codigoSigaa}
            placeholder="opcional"
            className={inputCls}
          />
        </Campo>

        <Campo rotulo="CH teórica * (horas)">
          <input
            name="chTeorica"
            type="number"
            min={0}
            step={1}
            required
            defaultValue={defaults?.chTeorica}
            placeholder="Ex.: 60"
            className={inputCls}
          />
        </Campo>
        <Campo rotulo="CH prática * (horas)">
          <input
            name="chPratica"
            type="number"
            min={0}
            step={1}
            required
            defaultValue={defaults?.chPratica}
            placeholder="Ex.: 0"
            className={inputCls}
          />
        </Campo>

        <Campo rotulo="Pré-requisito (vazio = não há)">
          <ChipSelect
            // Remonta ao trocar de PPC: as escolhas do outro currículo não valem.
            key={`pre-${ppcId}`}
            name="preRequisito"
            options={nomesRequisito}
            defaultValues={mesmoPpcOriginal ? defaults?.preRequisito : []}
            multiple
            emptyValue="não há"
            placeholder="Buscar disciplinas…"
            className={inputCls}
          />
        </Campo>
        <Campo rotulo="Correquisito (vazio = não há)">
          <ChipSelect
            key={`co-${ppcId}`}
            name="correquisito"
            options={nomesRequisito}
            defaultValues={mesmoPpcOriginal ? defaults?.correquisito : []}
            multiple
            emptyValue="não há"
            placeholder="Buscar disciplinas…"
            className={inputCls}
          />
        </Campo>
        <Campo rotulo="Disciplinas equivalentes (outro currículo)">
          <ChipSelect
            name="equivalentes"
            options={opcoesEquivalentes}
            defaultValues={defaults?.equivalentes}
            multiple
            joinWith=","
            placeholder="Buscar disciplinas do outro PPC…"
            className={inputCls}
          />
        </Campo>
      </fieldset>

      <fieldset className="grid grid-cols-1 gap-4 rounded-lg border border-ufsj-gray/30 bg-card p-6 shadow-sm">
        <Campo rotulo="Ementa *">
          <textarea
            name="ementa"
            required
            rows={4}
            defaultValue={defaults?.ementa}
            className={textareaCls}
          />
        </Campo>
        <Campo rotulo="Objetivos">
          <textarea
            name="objetivos"
            rows={4}
            defaultValue={defaults?.objetivos}
            className={textareaCls}
          />
        </Campo>
        <CampoBloco rotulo="Bibliografia básica *">
          <BibliografiaEditor
            name="bibliografiaBasica"
            defaultRefs={defaults?.bibliografiaBasica}
            placeholder="AUTOR, A. Título da obra. Cidade: Editora, ano."
            dica="Uma referência por linha (selecione e use B para negrito ou I para itálico)"
          />
        </CampoBloco>
        <CampoBloco rotulo="Bibliografia complementar *">
          <BibliografiaEditor
            name="bibliografiaComplementar"
            defaultRefs={defaults?.bibliografiaComplementar}
            placeholder="AUTOR, A. Título da obra. Cidade: Editora, ano."
            dica="Uma referência por linha (selecione e use B para negrito ou I para itálico)"
          />
        </CampoBloco>
      </fieldset>

      {state?.error && <p className="text-sm text-accent">{state.error}</p>}

      <div className="flex flex-wrap items-center justify-center gap-3">
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            data-descartar
            className={classesBotao({ tamanho: "lg" })}
          >
            Cancelar
          </button>
        ) : (
          <Link href="/disciplinas" className={classesBotao({ tamanho: "lg" })}>
            Cancelar
          </Link>
        )}
        <button
          type="button"
          onClick={() => {
            if (formRef.current)
              setPrevia(new FormData(formRef.current));
          }}
          className={classesBotao({ tom: "info-hover", tamanho: "lg" })}
        >
          Pré-visualizar Plano de Ensino
        </button>
        <button
          type="submit"
          disabled={pending}
          className={classesBotao({ tom: "confirmar-hover", tamanho: "lg" })}
        >
          {pending ? savingLabel : submitLabel}
        </button>
      </div>

      <ConfirmarSaida
        formRef={formRef}
        ativo={!!defaults}
        desativado={pending}
        aoDescartar={onCancel}
        salvar={
          onCancel
            ? (voltar) => {
                if (voltarRef.current) voltarRef.current.value = voltar ?? "";
                formRef.current?.requestSubmit();
              }
            : undefined
        }
      />
      <input type="hidden" name="_voltar" ref={voltarRef} defaultValue="" />

      {previa && (
        <PreviaPlano
          formData={previa}
          titulo="Pré-visualização do plano de ensino"
          onClose={() => setPrevia(null)}
        />
      )}
    </form>
  );
}
