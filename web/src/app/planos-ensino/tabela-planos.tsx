"use client";

import { useMemo, useState } from "react";
import { CopiarLink } from "@/components/copiar-link";
import { DicaHover } from "@/components/dica-hover";
import { useEditMode } from "@/components/edit-mode";
import { useEstadoPersistido } from "@/components/estado-persistido";
import { FiltrosToggle } from "@/components/filtros-toggle";
import { BotaoOrdenacao, type Dir } from "@/components/ordenacao";
import type { StatusOferta } from "@/db/schema";
import { ETAPAS_PLANO, planoSubmetido } from "@/lib/plano-status";
import { AcoesPlano } from "./acoes-plano";
import { CelulaAssinatura } from "./celula-assinatura";
import type { PlanoAssinadoInfo } from "./plano-assinado";
import { AcoesTodosPlanos } from "./acoes-todos-planos";
import { BotaoBaixarAssinados } from "./botao-assinados";
import {
  BotaoEnviarLink,
  BotaoEnviarSelecionados,
  BotaoEnviarTodos,
} from "./botoes-envio";
import {
  BotaoColetarSelecionados,
  BotaoColetarTodos,
} from "./botoes-coleta";
import { RevisaoModal } from "./revisao-modal";

export type LinhaPlano = {
  id: string;
  status: StatusOferta;
  componente: string;
  periodo: string;
  curriculo: string;
  docentes: string[];
  /** Links de edição por docente (só presentes quando o usuário pode editar). */
  links: { nome: string; url: string }[];
  temToken: boolean;
  statusTexto: string;
  /** Data/hora do marco, em linha própria dentro do chip (null = sem data). */
  statusDetalhe: string | null;
  statusCls: string;
  /** Etapa do processo (0 = aguardando link … 10 = assinado). Ordena e filtra. */
  statusOrdem: number;
  /**
   * Link já enviado ao docente → há ao menos histórico para ver: o nome da
   * disciplina vira o link que abre o modal (que, até a primeira submissão,
   * mostra somente o histórico).
   */
  podeAbrirRevisao: boolean;
  /** PDF assinado já arquivado (null = ainda não enviado). */
  assinado: PlanoAssinadoInfo | null;
};

type Campo = "disciplina" | "docentes" | "status";

const TODAS_ETAPAS = ETAPAS_PLANO.map((e) => e.ordem);

/**
 * Descarta o filtro guardado que não corresponda mais às etapas existentes
 * (lista de etapas alterada numa versão anterior, storage adulterado).
 */
function etapasValidas(v: unknown): boolean {
  return (
    v === null ||
    (Array.isArray(v) && v.every((e) => TODAS_ETAPAS.includes(e)))
  );
}

function normalizar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/** Alterna uma etapa dentro da seleção atual (`null` = todas marcadas). */
function alternar(atual: number[] | null, valor: number): number[] {
  const marcados = atual ?? TODAS_ETAPAS;
  return marcados.includes(valor)
    ? marcados.filter((v) => v !== valor)
    : TODAS_ETAPAS.filter((v) => marcados.includes(v) || v === valor);
}

/**
 * Atalhos para as combinações de etapas que a coordenação mais consulta, para
 * não precisar montá-las chip a chip.
 */
const PRESETS = [
  { rotulo: "Ação necessária", etapas: [0, 4, 7, 8] },
  { rotulo: "Validados", etapas: [8] },
  { rotulo: "Finalizados", etapas: [10] },
] as const;

/** Preset ativo = seleção atual tem exatamente as mesmas etapas. */
function presetAtivo(atual: number[] | null, preset: readonly number[]): boolean {
  return (
    atual !== null &&
    atual.length === preset.length &&
    preset.every((v) => atual.includes(v))
  );
}

function Chip({
  ativo,
  onClick,
  children,
}: {
  ativo: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-3 py-1 text-xs ${
        ativo
          ? "border-ufsj-red bg-ufsj-red text-ufsj-white"
          : "border-ufsj-gray/40 text-ufsj-gray hover:border-ufsj-red hover:text-accent"
      }`}
    >
      {children}
    </button>
  );
}

/** Chip coringa (Todos/Nenhum): mesma lógica, porém discreto. */
function ChipCoringa({
  ativo,
  onClick,
  children,
}: {
  ativo: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-2 py-0.5 text-xs ${
        ativo
          ? "border-ufsj-red bg-ufsj-red text-ufsj-white"
          : "border-ufsj-gray/30 text-ufsj-gray/70 hover:border-ufsj-red hover:text-accent"
      }`}
    >
      {children}
    </button>
  );
}

const AVISO_SEM_DOCENTE =
  "A oferta ainda não tem docente cadastrado, então não há a quem enviar o link";

const AVISO_LINK_JA_ENVIADO =
  "O link de preenchimento já foi enviado para esta disciplina";

const AVISO_JA_COLETADO =
  "Este plano de ensino já foi coletado para assinatura";

const AVISO_NAO_VALIDADO =
  "Só é possível coletar depois que o plano estiver validado na revisão";

/**
 * Uma oferta só entra no envio em massa do link enquanto o aguarda: já tendo
 * recebido, reenviar invalidaria o link em uso (e pode haver plano em edição).
 * Sem docente não há a quem enviar.
 */
function podeReceberLink(o: LinhaPlano): boolean {
  return o.status === "aguardando_link" && o.docentes.length > 0;
}

/** Mesma regra da coleta individual: só entra quem já foi validado na revisão. */
function podeSerColetado(o: LinhaPlano): boolean {
  return o.status === "finalizado";
}

/**
 * Checkbox de seleção de uma linha. Quando desabilitado (oferta sem PDF ou sem
 * docente), o hover exibe, junto ao cursor, o motivo (ver `DicaHover`).
 */
function CheckboxSelecao({
  marcado,
  habilitado,
  rotulo,
  aviso,
  onChange,
}: {
  marcado: boolean;
  habilitado: boolean;
  rotulo: string;
  /** Motivo mostrado no hover quando desabilitado. */
  aviso: string;
  onChange: () => void;
}) {
  const input = (
    <input
      type="checkbox"
      checked={marcado}
      disabled={!habilitado}
      onChange={onChange}
      aria-label={rotulo}
      className="h-4 w-4 accent-ufsj-red disabled:pointer-events-none disabled:opacity-40"
    />
  );

  if (habilitado) return <span className="inline-flex cursor-pointer">{input}</span>;

  return <DicaHover aviso={aviso}>{input}</DicaHover>;
}

/** Atualizador de `Set` que marca/desmarca um id (para o `setState`). */
function alternarNoConjunto(id: string) {
  return (atual: Set<string>) => {
    const proximo = new Set(atual);
    if (proximo.has(id)) proximo.delete(id);
    else proximo.add(id);
    return proximo;
  };
}

export function TabelaPlanos({
  linhas,
  podeEditar,
  cursoId,
  cursoSigla,
  semestreId,
  podeSubstituirAssinado,
}: {
  linhas: LinhaPlano[];
  podeEditar: boolean;
  /** Id do curso ativo — alvo das ações em massa do menu do cabeçalho. */
  cursoId: string;
  /** Sigla do curso ativo — é por ela que a rota do ZIP acha o semestre. */
  cursoSigla: string;
  /** Semestre exibido — alvo das ações em massa e dos ZIPs. */
  semestreId: string;
  /**
   * Se o usuário pode SUBSTITUIR um plano assinado já arquivado — restrito à
   * coordenação do curso, por apagar o documento anterior.
   */
  podeSubstituirAssinado: boolean;
}) {
  // Sem campo ativo mantém a ordem vinda do servidor (período, disciplina).
  const [campo, setCampo] = useState<Campo | null>(null);
  const [dir, setDir] = useState<Dir>("asc");
  // `null` = todas as etapas (sem filtro); um array restringe às etapas dadas.
  // Guardado no localStorage: a coordenação costuma voltar à página com o
  // mesmo recorte (ex.: "Ação necessária") ao longo do semestre.
  const [etapas, setEtapas] = useEstadoPersistido<number[] | null>(
    "fac:planos:etapas",
    null,
    etapasValidas,
  );
  const filtroAtivo = etapas !== null;
  // Visibilidade da coluna "Link preenchimento". Começa desligada: a vista
  // padrão da página é só disciplina/docente/status.
  const [colunaLink, setColunaLink] = useState(false);
  // Seleção do modo link, separada da do PDF: os critérios de elegibilidade são
  // diferentes (ter docente × ter PDF) e os modos não aparecem juntos.
  const [selecionadosLink, setSelecionadosLink] = useState<Set<string>>(
    new Set(),
  );
  // Visibilidade da coluna "Assinatura" (chip "Assinatura").
  const [colunaAssinatura, setColunaAssinatura] = useState(false);
  // Seleção do modo assinatura, separada da do link: aqui elegível é o plano
  // já validado, e os dois modos nunca aparecem juntos.
  const [selecionadosAssinatura, setSelecionadosAssinatura] = useState<
    Set<string>
  >(new Set());
  // Oferta cujo plano está aberto no modal de revisão (null = fechado).
  const [revisando, setRevisando] = useState<LinhaPlano | null>(null);
  // Modo edição (switch do cabeçalho): revela a coluna "Opções" à coordenação.
  const { enabled: modoEdicao } = useEditMode();
  const mostrarOpcoes = podeEditar && modoEdicao;

  // "Link preenchimento" e "Assinatura" são mutuamente exclusivos: ativar um desliga
  // o outro (clicar no já ativo apenas o desliga).
  function alternarColunaLink() {
    const proximo = !colunaLink;
    setColunaLink(proximo);
    if (proximo) setColunaAssinatura(false);
  }

  function alternarColunaAssinatura() {
    const proximo = !colunaAssinatura;
    setColunaAssinatura(proximo);
    if (proximo) setColunaLink(false);
  }

  function alternarSelecaoLink(id: string) {
    setSelecionadosLink(alternarNoConjunto(id));
  }

  function alternarSelecaoAssinatura(id: string) {
    setSelecionadosAssinatura(alternarNoConjunto(id));
  }

  // Clicar num campo já ativo inverte o sentido; num novo campo, assume A→Z.
  function ordenarPor(c: Campo) {
    if (c === campo) {
      setDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setCampo(c);
      setDir("asc");
    }
  }

  const visiveis = useMemo(() => {
    const filtradas =
      etapas === null
        ? linhas
        : linhas.filter((o) => etapas.includes(o.statusOrdem));
    if (!campo) return filtradas;

    const sinal = dir === "asc" ? 1 : -1;
    const porDisciplina = (a: LinhaPlano, b: LinhaPlano) =>
      normalizar(a.componente).localeCompare(normalizar(b.componente), "pt-BR");

    return [...filtradas].sort((a, b) => {
      if (campo === "docentes") {
        const da = normalizar(a.docentes.join(" · "));
        const dbn = normalizar(b.docentes.join(" · "));
        if (da !== dbn) return sinal * da.localeCompare(dbn, "pt-BR");
        return porDisciplina(a, b);
      }
      if (campo === "status") {
        if (a.statusOrdem !== b.statusOrdem)
          return sinal * (a.statusOrdem - b.statusOrdem);
        return porDisciplina(a, b);
      }
      return sinal * porDisciplina(a, b);
    });
  }, [linhas, campo, dir, etapas]);

  const marcados = etapas ?? TODAS_ETAPAS;
  // A coluna "Seleção" só serve a quem pode disparar as ações em massa; cada
  // modo tem a sua (mesma coluna, critérios de elegibilidade diferentes).
  const selecaoLink = colunaLink && podeEditar;
  const selecaoAssinatura = colunaAssinatura && podeEditar;
  const colSpan =
    3 +
    (colunaLink ? 1 : 0) +
    (selecaoLink || selecaoAssinatura ? 1 : 0) +
    (colunaAssinatura ? 1 : 0) +
    (mostrarOpcoes ? 1 : 0);
  // Alvo do envio em massa: ofertas que ainda não tiveram o link enviado.
  const pendentesLink = linhas.filter(
    (o) => o.status === "aguardando_link",
  ).length;
  // Só entram no envio as ofertas ainda listadas e elegíveis — a seleção pode
  // ter sobrado de um estado anterior (ela é persistida entre sessões).
  const idsSelecionadosLink = linhas
    .filter((o) => selecionadosLink.has(o.id) && podeReceberLink(o))
    .map((o) => o.id);
  // Alvo da coleta em massa: planos validados e ainda não coletados.
  const validados = linhas.filter(podeSerColetado).length;
  const idsSelecionadosAssinatura = linhas
    .filter((o) => selecionadosAssinatura.has(o.id) && podeSerColetado(o))
    .map((o) => o.id);
  // Alvo do ZIP de assinados: ofertas cujo PDF assinado já está arquivado.
  const assinados = linhas.filter((o) => o.assinado !== null).length;

  return (
    <>
    <div className="overflow-x-auto rounded-lg border border-ufsj-gray/30 bg-card shadow-sm">
      <table className="w-full text-sm">
        <thead>
          <FiltrosToggle
            titulo="Planos de Ensino"
            colSpan={colSpan}
            ativo={filtroAtivo}
            coluna={{
              rotulo: "Link preenchimento",
              visivel: colunaLink,
              onToggle: alternarColunaLink,
              children: podeEditar ? (
                <div className="flex flex-wrap items-center gap-2">
                  <BotaoEnviarTodos
                    cursoId={cursoId}
                    semestreId={semestreId}
                    quantidade={pendentesLink}
                  />
                  <BotaoEnviarSelecionados
                    cursoId={cursoId}
                    semestreId={semestreId}
                    ofertaIds={idsSelecionadosLink}
                  />
                </div>
              ) : undefined,
            }}
            assinatura={{
              rotulo: "Assinatura",
              visivel: colunaAssinatura,
              onToggle: alternarColunaAssinatura,
              children: (
                <div className="flex flex-wrap items-center gap-2">
                  {podeEditar && (
                    <>
                      <BotaoColetarTodos
                        cursoId={cursoId}
                        semestreId={semestreId}
                        cursoSigla={cursoSigla}
                        quantidade={validados}
                      />
                      <BotaoColetarSelecionados
                        cursoId={cursoId}
                        semestreId={semestreId}
                        cursoSigla={cursoSigla}
                        ofertaIds={idsSelecionadosAssinatura}
                      />
                    </>
                  )}
                  {/* Só leitura do que está arquivado: vale para quem apenas
                      acompanha o processo, não só para a coordenação. */}
                  <BotaoBaixarAssinados
                    cursoSigla={cursoSigla}
                    semestreId={semestreId}
                    quantidade={assinados}
                  />
                </div>
              ),
            }}
            menu={mostrarOpcoes ? <AcoesTodosPlanos cursoId={cursoId} semestreId={semestreId} /> : undefined}
          >
            <div className="space-y-1.5">
              <span className="text-xs font-medium uppercase tracking-wide text-ufsj-gray">
                Status do preenchimento
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-none items-center gap-1.5">
                  <ChipCoringa
                    ativo={etapas === null}
                    onClick={() => setEtapas(null)}
                  >
                    Todos
                  </ChipCoringa>
                  <ChipCoringa
                    ativo={etapas !== null && etapas.length === 0}
                    onClick={() => setEtapas([])}
                  >
                    Nenhum
                  </ChipCoringa>
                  {PRESETS.map((p) => (
                    <ChipCoringa
                      key={p.rotulo}
                      ativo={presetAtivo(etapas, p.etapas)}
                      onClick={() => setEtapas([...p.etapas])}
                    >
                      {p.rotulo}
                    </ChipCoringa>
                  ))}
                </div>
                <div className="h-5 w-px flex-none bg-ufsj-gray/25" />
                {ETAPAS_PLANO.map((e) => (
                  <Chip
                    key={e.ordem}
                    ativo={marcados.includes(e.ordem)}
                    onClick={() => setEtapas(alternar(etapas, e.ordem))}
                  >
                    {e.rotulo}
                  </Chip>
                ))}
              </div>
            </div>
          </FiltrosToggle>
          <tr className="border-b border-ufsj-gray/20 text-left text-xs uppercase tracking-wide text-ufsj-gray">
            <th className="px-4 py-3 font-semibold">
              <BotaoOrdenacao
                ativo={campo === "disciplina"}
                dir={dir}
                onClick={() => ordenarPor("disciplina")}
              >
                Disciplina
              </BotaoOrdenacao>
            </th>
            <th className="px-4 py-3 font-semibold">
              <BotaoOrdenacao
                ativo={campo === "docentes"}
                dir={dir}
                onClick={() => ordenarPor("docentes")}
              >
                Docente(s)
              </BotaoOrdenacao>
            </th>
            <th className="px-4 py-3 text-center font-semibold">
              <BotaoOrdenacao
                ativo={campo === "status"}
                dir={dir}
                onClick={() => ordenarPor("status")}
              >
                Status
              </BotaoOrdenacao>
            </th>
            {(selecaoLink || selecaoAssinatura) && (
              <th className="w-px px-4 py-3 text-center font-semibold normal-case">
                Seleção
              </th>
            )}
            {colunaLink && (
              <th className="px-4 py-3 text-center font-semibold normal-case">
                Link Preenchimento
              </th>
            )}
            {colunaAssinatura && (
              <th className="w-px whitespace-nowrap px-4 py-3 text-center font-semibold normal-case">
                Assinatura
              </th>
            )}
            {mostrarOpcoes && (
              <th className="w-px px-4 py-3 text-center font-semibold normal-case">
                Opções
              </th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-ufsj-gray/15">
          {visiveis.map((o) => (
            <tr
              key={o.id}
              className={`align-middle ${
                (selecaoLink &&
                  selecionadosLink.has(o.id) &&
                  podeReceberLink(o)) ||
                (selecaoAssinatura &&
                  selecionadosAssinatura.has(o.id) &&
                  podeSerColetado(o))
                  ? "bg-ufsj-red/5"
                  : ""
              }`}
            >
              <td className="px-4 py-3">
                {podeEditar && o.podeAbrirRevisao ? (
                  <button
                    type="button"
                    onClick={() => setRevisando(o)}
                    title={
                      planoSubmetido(o.status)
                        ? "Abrir o plano de ensino submetido"
                        : "Ver o histórico deste plano de ensino"
                    }
                    className="text-left font-medium text-accent hover:underline"
                  >
                    {o.componente}
                  </button>
                ) : (
                  <p className="font-medium">{o.componente}</p>
                )}
                <p className="text-xs text-ufsj-gray">
                  {o.periodo} período · PPC {o.curriculo}
                </p>
              </td>
              <td className="px-4 py-3">{o.docentes.join(" · ")}</td>
              <td className="px-4 py-3 text-center">
                {/* A revisão é aberta pelo nome da disciplina, não daqui. */}
                <span
                  className={`inline-flex flex-col items-center rounded-2xl px-3 py-1 text-center text-xs font-medium leading-tight ${o.statusCls}`}
                >
                  {o.statusTexto}
                  {o.statusDetalhe && (
                    <span className="text-[10px] font-normal opacity-80">
                      {o.statusDetalhe}
                    </span>
                  )}
                </span>
              </td>
              {selecaoLink && (
                <td className="px-4 py-3 text-center">
                  <CheckboxSelecao
                    marcado={selecionadosLink.has(o.id) && podeReceberLink(o)}
                    habilitado={podeReceberLink(o)}
                    rotulo={`Selecionar ${o.componente}`}
                    aviso={
                      o.docentes.length === 0
                        ? AVISO_SEM_DOCENTE
                        : AVISO_LINK_JA_ENVIADO
                    }
                    onChange={() => alternarSelecaoLink(o.id)}
                  />
                </td>
              )}
              {selecaoAssinatura && (
                <td className="px-4 py-3 text-center">
                  <CheckboxSelecao
                    marcado={
                      selecionadosAssinatura.has(o.id) && podeSerColetado(o)
                    }
                    habilitado={podeSerColetado(o)}
                    rotulo={`Selecionar ${o.componente}`}
                    aviso={
                      o.status === "coletado_assinatura"
                        ? AVISO_JA_COLETADO
                        : AVISO_NAO_VALIDADO
                    }
                    onChange={() => alternarSelecaoAssinatura(o.id)}
                  />
                </td>
              )}
              {colunaLink && (
                <td className="px-4 py-3">
                  {/* `w-fit` + `items-stretch`: a coluna encolhe até o mais
                      largo dos botões e todos ficam com essa largura. */}
                  <div className="mx-auto flex w-fit flex-col items-stretch gap-2">
                    {podeEditar &&
                      o.links.map((l) => (
                        <CopiarLink
                          key={l.url}
                          url={l.url}
                          rotulo={
                            o.links.length > 1 ? l.nome.split(" ")[0] : undefined
                          }
                        />
                      ))}
                    {podeEditar && (
                      <BotaoEnviarLink ofertaId={o.id} temToken={o.temToken} />
                    )}
                  </div>
                </td>
              )}
              {colunaAssinatura && (
                <td className="px-4 py-3 text-center">
                  {podeEditar && (
                    <CelulaAssinatura
                      ofertaId={o.id}
                      componente={o.componente}
                      status={o.status}
                      assinado={o.assinado}
                      podeSubstituir={podeSubstituirAssinado}
                    />
                  )}
                </td>
              )}
              {mostrarOpcoes && (
                <td className="px-4 py-3 text-center">
                  <AcoesPlano ofertaId={o.id} nome={o.componente} />
                </td>
              )}
            </tr>
          ))}
          {visiveis.length === 0 && (
            <tr>
              <td colSpan={colSpan} className="px-4 py-6 text-center text-ufsj-gray">
                Nenhuma disciplina para este filtro.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
    {revisando && (
      <RevisaoModal
        ofertaId={revisando.id}
        componente={revisando.componente}
        docentes={revisando.docentes}
        status={revisando.status}
        onClose={() => setRevisando(null)}
      />
    )}
    </>
  );
}
