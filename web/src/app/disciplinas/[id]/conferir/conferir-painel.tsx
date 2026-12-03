"use client";

import type { InferSelectModel } from "drizzle-orm";
import type { disciplina } from "@/db/schema";
import { Bibliografia } from "@/components/bibliografia";
import { DisciplinaForm, type EquivalenciaOpcao } from "../../nova/disciplina-form";
import type { DisciplinaFormState } from "../../actions";
import { montarDefaults } from "@/lib/disciplina-defaults";
import { useEdicao } from "./conferir-edicao";

type DisciplinaRow = InferSelectModel<typeof disciplina>;
type PpcOption = { id: string; ano: number; rotulo: string };
type Acao = (
  prev: DisciplinaFormState,
  formData: FormData,
) => Promise<DisciplinaFormState>;

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-1 border-b border-ufsj-gray/30 pb-0.5 text-sm font-bold uppercase">
        {titulo}
      </h2>
      <div className="text-justify text-sm leading-relaxed">{children}</div>
    </section>
  );
}

/**
 * Painel direito da tela de conferência. Alterna entre a visão somente-leitura
 * da extração do PPC e o modo de edição dos campos fixos (mesmo formulário do
 * cadastro), mantendo o PDF ao lado para comparação. Ao salvar, a action
 * redireciona de volta para esta tela, encerrando o modo de edição.
 */
export function ConferirPainel({
  d,
  ppcs,
  unidades,
  equivalenciaOpcoes,
  equivalentes,
  onSubmit,
}: {
  d: DisciplinaRow;
  ppcs: PpcOption[];
  unidades: string[];
  equivalenciaOpcoes: EquivalenciaOpcao[];
  equivalentes: string[];
  onSubmit: Acao;
}) {
  const { editando, setEditando } = useEdicao();

  if (editando) {
    return (
      <div className="overflow-y-auto bg-card p-5">
        <DisciplinaForm
          ppcs={ppcs}
          ppcSelecionado={undefined}
          unidades={unidades}
          equivalenciaOpcoes={equivalenciaOpcoes}
          onSubmit={onSubmit}
          defaults={montarDefaults(
            d,
            equivalenciaOpcoes.filter((o) => o.ppcId === d.ppcId).map((o) => o.nome),
            equivalentes,
          )}
          submitLabel="Salvar alterações"
          savingLabel="Salvando…"
          onCancel={() => setEditando(false)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4 overflow-y-auto bg-card p-5">
      <dl className="grid grid-cols-3 gap-x-4 gap-y-2 rounded border border-ufsj-gray/30 p-3 text-sm">
        {(
          [
            ["Componente", d.componenteCurricular],
            ["Período", d.periodo],
            ["Currículo", d.curriculo],
            ["Natureza", d.natureza],
            ["Unidade", d.unidadeAcademica],
            ["Turno", d.turno ?? "—"],
            ["CH Teórica", d.chTeorica ?? "—"],
            ["CH Prática", d.chPratica ?? "—"],
            ["CH Total", d.chTotal],
            ["Pré-requisito", d.preRequisito],
            ["Correquisito", d.correquisito],
            ["Cód. SIGAA", d.codigoSigaa ?? "—"],
          ] as const
        ).map(([rotulo, valor]) => (
          <div key={rotulo}>
            <dt className="text-xs font-semibold uppercase text-ufsj-gray">{rotulo}</dt>
            <dd>{valor}</dd>
          </div>
        ))}
      </dl>

      <Secao titulo="Ementa">
        <p>{d.ementa}</p>
      </Secao>
      <Secao titulo="Objetivos">
        <p>{d.objetivos}</p>
      </Secao>
      <Secao titulo="Bibliografia Básica">
        <Bibliografia refs={d.bibliografiaBasica} />
      </Secao>
      <Secao titulo="Bibliografia Complementar">
        <Bibliografia refs={d.bibliografiaComplementar} />
      </Secao>
    </div>
  );
}
