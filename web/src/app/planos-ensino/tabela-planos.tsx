"use client";

import { useMemo, useState, useTransition } from "react";
import { useBuscaUrl } from "@/components/use-busca-url";
import { createPortal } from "react-dom";
import { FiltrosToggle } from "@/components/filtros-toggle";
import { BotaoOrdenacao, type Dir } from "@/components/ordenacao";
import { BuscaExpansivel } from "@/components/busca-expansivel";
import { Chip, ChipCoringa } from "@/components/chips-filtro";
import type { StatusOferta } from "@/db/schema";
import { ETAPAS_PLANO, planoSubmetido } from "@/lib/plano-status";
import { AcoesLinkDocente } from "./acoes-link-docente";
import {
  BotaoAprovarSelecionados,
  BotaoAprovarTodos,
} from "./botao-aprovar-selecionados";
import { CelulaAprovacao } from "./celula-aprovacao";
import { CelulaAssinatura } from "./celula-assinatura";
import { CelulaBaixar } from "./celula-baixar";
import type { PlanoAssinadoInfo } from "./plano-assinado";
import {
  BotaoBaixarFinalizadosSelecionados,
  BotaoBaixarTodosFinalizados,
} from "./botao-assinados";
import {
  BotaoEnviarSelecionados,
  BotaoEnviarLembrete,
  BotaoEnviarTodos,
} from "./botoes-envio";
import {
  BotaoColetarSelecionados,
  BotaoColetarNaoColetados,
  BotaoColetarTodos,
} from "./botoes-coleta";
import {
  BotaoReinicializarSelecionados,
  BotaoReinicializarTodos,
} from "./botoes-reinicio";
import {
  useAtribuirRevisao,
  useModoPlanos,
  useSlotsPlanos,
} from "./planos-acoes";
import { AtribuirOpcao, type OpcaoAtribuicao } from "@/components/atribuir-opcao";
import { Botao } from "@/components/botao";
import { ModalConfirmacao } from "@/components/modal-confirmacao";
import { useToast } from "@/components/toast";
import {
  AvisoAlteracoesPendentes,
  useAlteracoesPendentes,
  useDestaqueAlteracoes,
} from "@/components/guarda-alteracoes";
import { salvarAtribuicoesRevisao } from "./actions";
import { RevisaoModal } from "./revisao-modal";

export type LinhaPlano = {
  id: string;
  status: StatusOferta;
  componente: string;
  periodo: string;
  curriculo: string;
  docentes: string[];
  /**
   * Docentes com o link de preenchimento ativo de cada um (`url` nulo = ainda
   * não gerado). Só presente quando o usuário pode editar: são segredos.
   */
  docentesLink: { professorId: string; nome: string; url: string | null }[];
  statusTexto: string;
  /** Data/hora do marco, em linha própria dentro do chip (null = sem data). */
  statusDetalhe: string | null;
  statusCls: string;
  /** Mensagem e cor da faixa de status do modal de revisão. */
  statusBanner: string;
  statusBannerCls: string;
  /** Etapa do processo (0 = aguardando link … 11 = assinado). Ordena e filtra. */
  statusOrdem: number;
  /**
   * Link já enviado ao docente → há ao menos histórico para ver: o nome da
   * disciplina vira o link que abre o modal (que, até a primeira submissão,
   * mostra somente o histórico).
   */
  podeAbrirRevisao: boolean;
  /** PDF assinado já arquivado (null = ainda não enviado). */
  assinado: PlanoAssinadoInfo | null;
  /** Revisores atribuídos ao plano (colegiado/coordenação do curso). */
  revisores: { usuarioId: string; nome: string; detalhe: string }[];
};

type Campo = "disciplina" | "docentes" | "status";

const TODAS_ETAPAS = ETAPAS_PLANO.map((e) => e.ordem);

/** Etapa "Aguardando link": plano que ainda não recebeu o primeiro link. */
const ETAPA_AGUARDANDO_LINK = 0;

/**
 * Filtro automático do modo Link Preenchimento: aguardando link, mais os que já
 * receberam o link e ainda não submeteram (link enviado/aberto, rascunho salvo,
 * rascunho de revisão salvo).
 */
const ETAPAS_LINK = [ETAPA_AGUARDANDO_LINK, 1, 2, 3, 5];

/** Etapas "Plano submetido" e "Revisão submetida": esperam análise da coordenação. */
const ETAPAS_AGUARDANDO_REVISAO = [6, 7];

/** Só planos aguardando análise podem receber (ou perder) analista. */
const podeAtribuirAnalise = (o: LinhaPlano) => o.status === "aguardando_revisao";

/** Etapas "Plano validado" e "Plano aprovado": os que aguardam (ou já têm) a aprovação. */
const ETAPAS_APROVACAO = [8, 9];

/** Etapas "Plano aprovado" e "Coletado p/ assinatura": os que têm PDF oficial a baixar. */
const ETAPAS_BAIXAR = [9, 10];

/** Etapa "Coletado p/ assinatura": os que já podem receber o plano assinado. */
const ETAPAS_SUBIR = [10];

/** Etapa "Plano finalizado": plano assinado já arquivado. */
const ETAPAS_FINALIZADOS = [11];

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
  { rotulo: "Ação necessária", etapas: [0, 4, 7, 8, 9] },
  { rotulo: "Validados", etapas: [8] },
  { rotulo: "Aprovados", etapas: [9] },
  { rotulo: "Finalizados", etapas: [11] },
] as const;

/** Preset ativo = seleção atual tem exatamente as mesmas etapas. */
function presetAtivo(atual: number[] | null, preset: readonly number[]): boolean {
  return (
    atual !== null &&
    atual.length === preset.length &&
    preset.every((v) => atual.includes(v))
  );
}

const AVISO_SEM_DOCENTE =
  "A oferta ainda não tem docente cadastrado, então não há a quem enviar o link";

const AVISO_LINK_JA_ENVIADO =
  "O link de preenchimento já foi enviado para esta disciplina";

const AVISO_SEM_PREENCHIMENTO =
  "Este plano ainda aguarda o link: não há preenchimento a reinicializar";

const AVISO_JA_ASSINADO =
  "Este plano já tem o PDF assinado arquivado e não pode ser reinicializado";

/**
 * Só há o que reinicializar depois que o link foi enviado, e nunca quando o
 * plano assinado já está arquivado (definitivo).
 */
function podeSerReinicializado(o: LinhaPlano): boolean {
  return o.status !== "aguardando_link" && o.assinado === null;
}

/**
 * Uma oferta só entra no envio em massa do link enquanto o aguarda: já tendo
 * recebido, reenviar invalidaria o link em uso (e pode haver plano em edição).
 * Sem docente não há a quem enviar.
 */
function podeReceberLink(o: LinhaPlano): boolean {
  return o.status === "aguardando_link" && o.docentes.length > 0;
}

/** Já recebeu o link, mas o docente ainda não submeteu o plano → cabe lembrete. */
function podeReceberLembrete(o: LinhaPlano): boolean {
  return (
    (o.status === "link_enviado" ||
      o.status === "link_aberto" ||
      o.status === "em_preenchimento" ||
      o.status === "em_revisao") &&
    o.docentes.length > 0
  );
}

/** Mesma regra da coleta individual: só entra quem já foi aprovado. */
function podeSerColetado(o: LinhaPlano): boolean {
  return o.status === "aprovado";
}

/** Plano validado na análise, à espera de aprovação. */
function podeSerAprovado(o: LinhaPlano): boolean {
  return o.status === "finalizado";
}

/** Finalizado = já tem o plano assinado arquivado no FAC. */
function podeSerFinalizado(o: LinhaPlano): boolean {
  return o.assinado !== null;
}

/** Tem PDF oficial para baixar: aprovado ou já coletado para assinatura. */
function podeSerBaixado(o: LinhaPlano): boolean {
  return o.status === "aprovado" || o.status === "coletado_assinatura";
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
  podeReiniciar,
  cursoId,
  cursoSigla,
  semestreId,
  semestreRotulo,
  cursoNome,
  podeSubstituirAssinado,
  opcoesRevisor,
}: {
  /** Nome abreviado do curso ativo, exibido no título da tabela. */
  cursoNome: string;
  /** Colegiado e coordenação do curso, mais admin, elegíveis a revisor. */
  opcoesRevisor: OpcaoAtribuicao[];
  /** Semestre exibido, em texto (ex.: "2027/1") — aparece no centro da barra de título. */
  semestreRotulo: string;
  linhas: LinhaPlano[];
  podeEditar: boolean;
  podeReiniciar: boolean;
  /** Id do curso ativo — alvo das ações em massa do menu do cabeçalho. */
  cursoId: string;
  /** Sigla do curso ativo — é por ela que a rota do ZIP acha o semestre. */
  cursoSigla: string;
  /** Semestre exibido — alvo das ações em massa e dos ZIPs. */
  semestreId: string;
  /**
   * Se o usuário pode SUBSTITUIR um plano assinado já arquivado — restrito à
   * coordenação do curso, por trocar o titular (o anterior é preservado).
   */
  podeSubstituirAssinado: boolean;
}) {
  // Ordem padrão: por status, de "Aguardando envio do link" (topo) até
  // "Plano finalizado" (fim); empates seguem por disciplina.
  const [campo, setCampo] = useState<Campo | null>("status");
  const [dir, setDir] = useState<Dir>("asc");
  // `null` = todas as etapas (sem filtro); um array restringe às etapas dadas.
  // Não é persistido: a página sempre abre mostrando todos os planos.
  const [etapas, setEtapas] = useState<number[] | null>(null);
  const filtroAtivo = etapas !== null;
  // Busca por nome de disciplina ou docente (não persistida).
  const [busca, setBusca] = useBuscaUrl();
  // Modos Link Preenchimento, Assinatura e Reinicializar: ligados pelos botões
  // da barra do modo edição (mutuamente exclusivos; a vista padrão da página é
  // só disciplina/docente/status). Só valem para quem pode editar.
  const modoPlanos = useModoPlanos();
  const {
    slotLink,
    slotBaixar,
    slotAprovacao,
    slotFinalizados,
    slotReinicio,
    slotAtribuicao,
    slotSorteio,
  } = useSlotsPlanos();
  // Modo Link: sem coluna própria, a seleção é feita nas próprias linhas.
  const selecaoLink = podeEditar && modoPlanos === "link";
  const modoBaixar = podeEditar && modoPlanos === "baixar";
  const modoSubir = podeEditar && modoPlanos === "subir";
  // Modo Aprovação: coluna "Aprovação" (botão "Aprovar") — a mais à direita.
  const modoAprovacao = podeEditar && modoPlanos === "aprovacao";
  const modoFinalizados = podeEditar && modoPlanos === "finalizados";
  // Só o modo Subir tem coluna própria (PDF assinado); o Baixar trabalha
  // clicando nas linhas e pelos botões em massa.
  const colunaAssinatura = modoSubir;
  // O modo Baixar tem a coluna "Baixar PDF do Plano" (botão-ícone por linha).
  const colunaBaixar = modoBaixar;
  const modoReinicio = podeReiniciar && modoPlanos === "reinicio";
  const modoRevisao = podeEditar && modoPlanos === "revisao";
  // Sub-modo da Revisão: coluna "Atribuído a" com os revisores de cada plano.
  const atribuindoRevisao = useAtribuirRevisao();
  const colunaRevisores = podeEditar && atribuindoRevisao;
  // A coluna "Atribuído a" aparece em toda a Análise (somente leitura); só com
  // "Atribuir Análises" ligado ela vira editável.
  const mostrarAnalistas = modoRevisao;
  // Atribuições de revisão são RASCUNHO até "Salvar Atribuições": guarda, por
  // plano alterado, o conjunto desejado de revisores (ids). Planos sem entrada
  // mostram o que está gravado.
  const [rascunhoRevisores, setRascunhoRevisores] = useState<
    Record<string, string[]>
  >({});
  const [confirmandoRevisores, setConfirmandoRevisores] = useState(false);
  const [salvandoRevisores, iniciarSalvarRevisores] = useTransition();
  const { notificar, toast } = useToast();
  // Sair da atribuição (ou do modo Revisão) descarta o rascunho. Ajuste feito
  // durante o render, ao notar a troca, para não gerar um render a mais.
  const [colunaRevisoresVista, setColunaRevisoresVista] =
    useState(colunaRevisores);
  if (colunaRevisoresVista !== colunaRevisores) {
    setColunaRevisoresVista(colunaRevisores);
    if (!colunaRevisores) setRascunhoRevisores({});
  }
  // Filtro automático por modo de edição. Cada modo abaixo tem um preset de
  // etapas; ao entrar num modo, a área de filtros abre e o filtro de status
  // passa ao preset dele. O filtro que o usuário tinha ANTES de qualquer modo
  // fica guardado uma única vez (`filtroModo.base`): trocar direto de um modo para
  // outro só troca o preset, sem regravar a base; ao sair de todos os modos a
  // base volta — salvo se o usuário mexeu no filtro nesse meio-tempo.
  // Feito num só ajuste durante o render: nada depende de valores "velhos" nem
  // da ordem em que efeitos de vários modos rodariam.
  const [sinalFiltros, setSinalFiltros] = useState(0);
  // `etapas: null` = modo que desliga os filtros (mostra todos os planos).
  const presetDoModo: { etapas: readonly number[] | null } | null = selecaoLink
    ? { etapas: ETAPAS_LINK }
    : modoRevisao
      ? { etapas: ETAPAS_AGUARDANDO_REVISAO }
      : modoAprovacao
        ? { etapas: ETAPAS_APROVACAO }
        : modoBaixar
          ? { etapas: ETAPAS_BAIXAR }
          : modoSubir
            ? { etapas: ETAPAS_SUBIR }
            : modoFinalizados
              ? { etapas: ETAPAS_FINALIZADOS }
              : modoReinicio
                ? { etapas: null }
                : null;
  const chavePreset = presetDoModo
    ? presetDoModo.etapas
      ? presetDoModo.etapas.join(",")
      : "*"
    : "";
  // `base`: filtro de antes de qualquer modo; `aplicado`: preset em vigor.
  const [filtroModo, setFiltroModo] = useState<{
    base: number[] | null;
    aplicado: readonly number[] | null;
  } | null>(null);
  const [chavePresetVista, setChavePresetVista] = useState("");
  // Ajuste durante o render, ao notar a troca de modo: lê o `etapas` atual
  // (nunca um valor velho) e dispensa efeitos.
  if (chavePresetVista !== chavePreset) {
    setChavePresetVista(chavePreset);
    if (presetDoModo) {
      const alvo = presetDoModo.etapas;
      setFiltroModo((f) => ({
        base: f ? f.base : etapas,
        aplicado: alvo,
      }));
      setEtapas(alvo ? [...alvo] : null);
      // Sem filtro (Reinicializar), não há o que mostrar na área de filtros.
      if (alvo) setSinalFiltros((n) => n + 1);
    } else if (filtroModo) {
      // Só restaura se o filtro ainda é o do modo (o usuário não o alterou).
      const intacto =
        filtroModo.aplicado === null
          ? etapas === null
          : presetAtivo(etapas, filtroModo.aplicado);
      if (intacto) setEtapas(filtroModo.base);
      setFiltroModo(null);
    }
  }
  // Seleção do modo reinicializar: elegível é o plano que já saiu do início.
  const [selecionadosReinicio, setSelecionadosReinicio] = useState<
    Set<string>
  >(new Set());
  // Seleção do modo link, separada da do PDF: os critérios de elegibilidade são
  // diferentes (ter docente × ter PDF) e os modos não aparecem juntos.
  const [selecionadosLink, setSelecionadosLink] = useState<Set<string>>(
    new Set(),
  );
  // Seleção do modo assinatura, separada da do link: aqui elegível é o plano
  // já validado, e os dois modos nunca aparecem juntos.
  const [selecionadosAssinatura, setSelecionadosAssinatura] = useState<
    Set<string>
  >(new Set());
  // Seleção do modo Aprovação (elegível: plano validado, ainda não aprovado).
  const [selecionadosAprovacao, setSelecionadosAprovacao] = useState<
    Set<string>
  >(new Set());
  // Seleção do modo Planos Finalizados (elegível: plano com assinado arquivado).
  const [selecionadosFinalizados, setSelecionadosFinalizados] = useState<
    Set<string>
  >(new Set());
  // Oferta cujo plano está aberto no modal de revisão (null = fechado).
  const [revisando, setRevisando] = useState<LinhaPlano | null>(null);

  function alternarSelecaoLink(id: string) {
    setSelecionadosLink(alternarNoConjunto(id));
  }

  function alternarSelecaoAssinatura(id: string) {
    setSelecionadosAssinatura(alternarNoConjunto(id));
  }

  function alternarSelecaoReinicio(id: string) {
    setSelecionadosReinicio(alternarNoConjunto(id));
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
    const porEtapa =
      etapas === null
        ? linhas
        : linhas.filter((o) => etapas.includes(o.statusOrdem));
    const termo = normalizar(busca.trim());
    const filtradas = termo
      ? porEtapa.filter((o) =>
          normalizar(`${o.componente} ${o.docentes.join(" ")}`).includes(termo),
        )
      : porEtapa;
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
  }, [linhas, campo, dir, etapas, busca]);

  const marcados = etapas ?? TODAS_ETAPAS;
  // Nos modos Link, Baixar Validado, Finalizados e Reinicializar a seleção é
  // feita clicando na própria linha (sem coluna extra).
  const colSpan =
    3 +
    (selecaoLink ? 1 : 0) +
    (colunaAssinatura ? 1 : 0) +
    (colunaBaixar ? 1 : 0) +
    (modoAprovacao ? 1 : 0) +
    (mostrarAnalistas ? 1 : 0);
  // Hover nos botões de "Planos Finalizados": amarelo realça todos os
  // finalizados; azul, só os selecionados.
  const [realceFinalizados, setRealceFinalizados] = useState<
    "todos" | "selecionados" | null
  >(null);
  // Hover em "Enviar link para os faltantes": realça as linhas-alvo.
  const [realceFaltantes, setRealceFaltantes] = useState(false);
  // Hover nos botões de "Reinicializar": amarelo realça todos os planos com
  // preenchimento; azul, só os selecionados.
  const [realceReinicio, setRealceReinicio] = useState<
    "todos" | "selecionados" | null
  >(null);
  // Hover nos botões de "Baixar Aprovados em PDF": amarelo realça todos os
  // validados; azul, só os selecionados.
  const [realceBaixar, setRealceBaixar] = useState<
    "todos" | "nao_coletados" | "selecionados" | null
  >(null);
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
  const naoColetados = linhas.filter(podeSerColetado).length;
  // Alvo de "todos os validados": coletados ou não.
  const validados = linhas.filter(podeSerBaixado).length;
  const idsSelecionadosAssinatura = linhas
    .filter((o) => selecionadosAssinatura.has(o.id) && podeSerBaixado(o))
    .map((o) => o.id);
  // Alvo da reinicialização: planos com andamento (todos, ou só os marcados).
  const reinicializaveis = linhas.filter(podeSerReinicializado).length;
  const idsSelecionadosReinicio = linhas
    .filter((o) => selecionadosReinicio.has(o.id) && podeSerReinicializado(o))
    .map((o) => o.id);
  // Alvo do ZIP de assinados: ofertas cujo PDF assinado já está arquivado.
  const assinados = linhas.filter(podeSerFinalizado).length;
  // Revisores atuais (rascunho, se houver) de um plano e nome de cada um.
  const revisoresDe = (o: LinhaPlano) =>
    rascunhoRevisores[o.id] ?? o.revisores.map((r) => r.usuarioId);
  const nomeRevisor = (o: LinhaPlano, id: string) =>
    o.revisores.find((r) => r.usuarioId === id)?.nome ??
    opcoesRevisor.find((p) => p.id === id)?.nome ??
    "—";
  function alterarRevisores(o: LinhaPlano, novos: string[]) {
    const originais = o.revisores.map((r) => r.usuarioId);
    const igual =
      novos.length === originais.length &&
      novos.every((id) => originais.includes(id));
    setRascunhoRevisores((atual) => {
      const proximo = { ...atual };
      if (igual) delete proximo[o.id];
      else proximo[o.id] = novos;
      return proximo;
    });
  }
  const alteracoesRevisores = linhas
    .filter((o) => rascunhoRevisores[o.id] !== undefined)
    .map((o) => ({ ofertaId: o.id, usuarioIds: rascunhoRevisores[o.id] }));
  // Sorteio de análises: participantes (todos, menos os desmarcados), carga de
  // cada membro no semestre e o sorteio em si (rascunho, como a atribuição manual).
  const [excluidosSorteio, setExcluidosSorteio] = useState<Set<string>>(
    () => new Set(),
  );
  const participantes = opcoesRevisor.filter((p) => !excluidosSorteio.has(p.id));
  // Planos que o sorteio distribui: aguardando análise e sem analista gravado.
  // (Os demais planos, com analista ou em outras etapas, só pesam na carga.)
  const alvoSorteio = linhas.filter(
    (o) => podeAtribuirAnalise(o) && o.revisores.length === 0,
  );
  const idsAlvoSorteio = new Set(alvoSorteio.map((o) => o.id));
  // Análises de cada membro no semestre: gravadas + rascunho dos demais planos.
  const cargaBase = new Map<string, number>();
  for (const o of linhas) {
    if (idsAlvoSorteio.has(o.id)) continue;
    for (const id of revisoresDe(o))
      cargaBase.set(id, (cargaBase.get(id) ?? 0) + 1);
  }
  const cargaAtual = new Map(cargaBase);
  for (const o of alvoSorteio)
    for (const id of revisoresDe(o))
      cargaAtual.set(id, (cargaAtual.get(id) ?? 0) + 1);
  function alternarParticipante(id: string) {
    setExcluidosSorteio((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  }
  function sortearAnalises() {
    if (participantes.length === 0 || alvoSorteio.length === 0) return;
    // Embaralha os planos e entrega cada um a quem tem MENOS análises no
    // momento (empate: ao acaso) — assim a carga fica equilibrada ao fim.
    const embaralhar = <T,>(v: T[]) => {
      const a = [...v];
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    };
    const carga = new Map(
      participantes.map((p) => [p.id, cargaBase.get(p.id) ?? 0]),
    );
    const sorteados: Record<string, string[]> = {};
    for (const o of embaralhar(alvoSorteio)) {
      const menor = Math.min(...carga.values());
      const candidatos = [...carga.entries()]
        .filter(([, n]) => n === menor)
        .map(([id]) => id);
      const escolhido = candidatos[Math.floor(Math.random() * candidatos.length)];
      sorteados[o.id] = [escolhido];
      carga.set(escolhido, menor + 1);
    }
    setRascunhoRevisores((atual) => {
      const proximo = { ...atual };
      for (const o of alvoSorteio) delete proximo[o.id];
      return { ...proximo, ...sorteados };
    });
    // Os sorteados são sempre planos aguardando análise: se o filtro os esconde,
    // mostra todos para o resultado ficar visível.
    if (etapas !== null && !ETAPAS_AGUARDANDO_REVISAO.every((e) => etapas.includes(e)))
      setEtapas(null);
    notificar(
      `${alvoSorteio.length} plano(s) sorteado(s) entre ${participantes.length} membro(s). Salve as atribuições para valer.`,
      "sucesso",
    );
  }
  // Depois do aviso de saída, Salvar/Descartar já aparecem coloridos.
  const destacarSalvar = useDestaqueAlteracoes();
  // Com atribuições não salvas, sair da tela/do modo/do modo edição só abre um
  // aviso (ver `guarda-alteracoes`).
  useAlteracoesPendentes(
    colunaRevisores && alteracoesRevisores.length > 0,
    "Você tem atribuições de análise ainda não salvas. Clique em “Salvar Atribuições” para mantê-las, ou em “Descartar” para abandoná-las, antes de mudar de modo ou sair desta página.",
  );
  // Quem será avisado por e-mail: os recém-atribuídos, com a contagem de planos.
  const novosPorRevisor = new Map<string, number>();
  for (const o of linhas) {
    const novos = rascunhoRevisores[o.id];
    if (!novos) continue;
    const originais = o.revisores.map((r) => r.usuarioId);
    for (const id of novos)
      if (!originais.includes(id))
        novosPorRevisor.set(id, (novosPorRevisor.get(id) ?? 0) + 1);
  }
  const nomesAvisados = [...novosPorRevisor.keys()].map(
    (id) => opcoesRevisor.find((p) => p.id === id)?.nome ?? "—",
  );
  function salvarRevisores() {
    setConfirmandoRevisores(false);
    iniciarSalvarRevisores(async () => {
      const r = await salvarAtribuicoesRevisao(
        cursoId,
        semestreId,
        alteracoesRevisores,
      );
      if ("error" in r) {
        notificar(r.error, "erro");
        return;
      }
      setRascunhoRevisores({});
      notificar(
        r.emails > 0
          ? `Atribuições salvas. ${r.emails} e-mail(s) enviado(s) aos analistas.`
          : "Atribuições salvas.",
        "sucesso",
      );
    });
  }

  // Só entram na aprovação em massa os planos ainda validados e listados (a
  // seleção pode ter sobrado de um plano que já foi aprovado).
  const idsSelecionadosAprovacao = linhas
    .filter((o) => selecionadosAprovacao.has(o.id) && podeSerAprovado(o))
    .map((o) => o.id);

  const idsSelecionadosFinalizados = linhas
    .filter((o) => selecionadosFinalizados.has(o.id) && podeSerFinalizado(o))
    .map((o) => o.id);

  return (
    <>
    {/* Na atribuição de revisores o overflow é liberado para a lista de opções não ser cortada. */}
    <div className={`${colunaRevisores ? "" : "overflow-x-auto"} rounded-lg border border-ufsj-gray/30 bg-card shadow-sm`}>
      <table className="tabela-cards w-full text-sm">
        <thead>
          <FiltrosToggle
            tituloDestacado
            titulo={`Planos de Ensino · ${cursoNome} · ${semestreRotulo}`}
            colSpan={colSpan}
            ativo={filtroAtivo}
            abrirFiltros={sinalFiltros}
            aoFecharFiltros={() => setEtapas(null)}
            buscaTitulo={
              <BuscaExpansivel
                valor={busca}
                onChange={setBusca}
                rotulo="Buscar disciplina ou docente"
                placeholder="Buscar por disciplina ou docente…"
                larguraAberta="w-[min(18rem,calc(100vw-4rem))]"
              />
            }
          >
            <div className="space-y-1.5 text-center">
              <span className="block text-xs font-medium uppercase tracking-wide text-ufsj-gray">
                Filtros - Status do Preenchimento
              </span>
              <div className="flex flex-col items-center gap-2">
                <div className="flex flex-wrap items-center justify-center gap-1.5">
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
                <div className="flex flex-wrap items-center justify-center gap-2">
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
            {mostrarAnalistas && (
              <th className="px-4 py-3 font-semibold normal-case col-desktop">
                Atribuído a
              </th>
            )}
            {selecaoLink && (
              <th className="w-px whitespace-nowrap px-4 py-3 text-center font-semibold normal-case col-desktop">
                Link
              </th>
            )}
            {colunaBaixar && (
              <th className="w-px whitespace-nowrap px-4 py-3 text-center font-semibold normal-case col-desktop">
                Baixar PDF do Plano
              </th>
            )}
            {colunaAssinatura && (
              <th className="w-px whitespace-nowrap px-4 py-3 text-center font-semibold normal-case col-desktop">
                Subir plano assinado
              </th>
            )}
            {modoAprovacao && (
              <th className="w-px whitespace-nowrap px-4 py-3 text-center font-semibold normal-case col-desktop">
                Aprovação
              </th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-ufsj-gray/15">
          {visiveis.map((o) => {
            // Modos Link, Baixar Validado, Planos Finalizados e Reinicializar:
            // a própria linha é o seletor (hover e seleção em azul).
            const linhaSelecionavel =
              (selecaoLink && podeReceberLink(o)) ||
              (modoBaixar && podeSerBaixado(o)) ||
              (modoAprovacao && podeSerAprovado(o)) ||
              (modoFinalizados && podeSerFinalizado(o)) ||
              (modoReinicio && podeSerReinicializado(o));
            const linhaSelecionada =
              linhaSelecionavel &&
              (selecaoLink
                ? selecionadosLink
                : modoFinalizados
                  ? selecionadosFinalizados
                  : modoAprovacao
                    ? selecionadosAprovacao
                    : modoReinicio
                      ? selecionadosReinicio
                      : selecionadosAssinatura
              ).has(o.id);
            // Modo Análise: planos à espera de análise ficam em amarelo e a
            // linha inteira abre o modal de análise. Na atribuição de análise
            // o realce continua, mas a linha deixa de ser clicável (o modal
            // abre só pelo título da disciplina).
            const linhaRevisavel =
              modoRevisao && o.status === "aguardando_revisao";
            const linhaAbreModal = linhaRevisavel && !colunaRevisores;
            // Linha fora da seleção em massa: o motivo vai no hover das células
            // de texto (os ícones da coluna Link têm dicas próprias).
            const motivoSemSelecao =
              selecaoLink && !linhaSelecionavel
                ? o.docentes.length === 0
                  ? AVISO_SEM_DOCENTE
                  : AVISO_LINK_JA_ENVIADO
                : modoReinicio && !linhaSelecionavel
                  ? o.assinado !== null
                    ? AVISO_JA_ASSINADO
                    : AVISO_SEM_PREENCHIMENTO
                  : undefined;
            return (
            <tr
              key={o.id}
              onClick={
                linhaSelecionavel || linhaAbreModal
                  ? (e) => {
                      // Cliques em portais (balões, modais) também borbulham
                      // pela árvore React; e controles da linha têm ação própria.
                      if (!e.currentTarget.contains(e.target as Node)) return;
                      if (
                        (e.target as HTMLElement).closest(
                          "button, a, input, label, form",
                        )
                      )
                        return;
                      if (linhaAbreModal) setRevisando(o);
                      else if (modoBaixar) alternarSelecaoAssinatura(o.id);
                      else if (modoFinalizados)
                        setSelecionadosFinalizados(alternarNoConjunto(o.id));
                      else if (modoAprovacao)
                        setSelecionadosAprovacao(alternarNoConjunto(o.id));
                      else if (modoReinicio) alternarSelecaoReinicio(o.id);
                      else alternarSelecaoLink(o.id);
                    }
                  : undefined
              }
              aria-selected={linhaSelecionavel ? linhaSelecionada : undefined}
              className={`align-middle transition-colors ${
                realceFaltantes && o.status === "aguardando_link"
                  ? "bg-yellow-500/10"
                  : modoReinicio &&
                      realceReinicio === "todos" &&
                      podeSerReinicializado(o)
                    ? "bg-yellow-500/10"
                    : modoReinicio &&
                        realceReinicio === "selecionados" &&
                        selecionadosReinicio.has(o.id) &&
                        podeSerReinicializado(o)
                      ? "bg-blue-500/20"
                      : modoBaixar &&
                      ((realceBaixar === "todos" && podeSerBaixado(o)) ||
                        (realceBaixar === "nao_coletados" &&
                          podeSerColetado(o)))
                    ? "bg-yellow-500/10"
                    : modoBaixar &&
                        realceBaixar === "selecionados" &&
                        selecionadosAssinatura.has(o.id) &&
                        podeSerBaixado(o)
                      ? "bg-blue-500/20"
                      : modoFinalizados &&
                          realceFinalizados === "todos" &&
                          podeSerFinalizado(o)
                        ? "bg-yellow-500/10"
                        : modoFinalizados &&
                            realceFinalizados === "selecionados" &&
                            selecionadosFinalizados.has(o.id) &&
                            podeSerFinalizado(o)
                          ? "bg-blue-500/20"
                          : linhaSelecionada
                  ? "bg-blue-500/20 hover:bg-blue-500/25"
                  : linhaSelecionavel
                    ? "cursor-pointer select-none hover:bg-blue-500/10"
                    : linhaAbreModal
                      ? "cursor-pointer select-none bg-yellow-500/10 hover:bg-yellow-500/20"
                      : linhaRevisavel
                        ? "bg-yellow-500/10"
                        : ""
              }`}
            >
              <td className="px-4 py-3" title={motivoSemSelecao}>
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
              <td data-label="Docente(s)" className="px-4 py-3" title={motivoSemSelecao}>
                {o.docentes.join(" · ")}
              </td>
              <td data-label="Status" className="px-4 py-3 text-center">
                {/* A análise é aberta pelo nome da disciplina, não daqui. */}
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
              {mostrarAnalistas && (
                <td data-label="Atribuído a" className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {revisoresDe(o).map((id) =>
                      !(colunaRevisores && podeAtribuirAnalise(o)) ? (
                        <span
                          key={id}
                          className="inline-flex items-center rounded-full bg-ufsj-gray/10 px-3 py-1 text-xs font-medium text-ufsj-gray"
                        >
                          {nomeRevisor(o, id)}
                        </span>
                      ) : (
                      <button
                        key={id}
                        type="button"
                        onClick={() =>
                          alterarRevisores(
                            o,
                            revisoresDe(o).filter((x) => x !== id),
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-full bg-ufsj-red/10 px-3 py-1 text-xs font-medium text-accent hover:bg-ufsj-red/20"
                        title="clique para remover"
                      >
                        {nomeRevisor(o, id)}
                        <span aria-hidden className="text-base leading-none">
                          ×
                        </span>
                      </button>
                      ),
                    )}
                    {colunaRevisores &&
                      podeAtribuirAnalise(o) &&
                      opcoesRevisor.length > 0 && (
                      <AtribuirOpcao
                        opcoes={opcoesRevisor}
                        jaAtribuidos={revisoresDe(o)}
                        placeholder="Buscar analista…"
                        rotuloBotao="Atribuir análise"
                        onAtribuir={(usuarioId) =>
                          alterarRevisores(o, [...revisoresDe(o), usuarioId])
                        }
                      />
                    )}
                    {(!(colunaRevisores && podeAtribuirAnalise(o)) ||
                      opcoesRevisor.length === 0) &&
                      revisoresDe(o).length === 0 && (
                        <span
                          className="text-ufsj-gray/70"
                          title={
                            podeAtribuirAnalise(o) || !colunaRevisores
                              ? undefined
                              : "Só planos submetidos (aguardando análise) recebem analista."
                          }
                        >
                          —
                        </span>
                      )}
                  </div>
                </td>
              )}
              {selecaoLink && (
                <td data-label="Link" className="px-4 py-3">
                  <div className="flex flex-col items-center gap-1">
                    {o.docentesLink.map((d) => (
                      <AcoesLinkDocente
                        key={d.professorId}
                        ofertaId={o.id}
                        professorId={d.professorId}
                        nome={d.nome}
                        disciplina={o.componente}
                        url={d.url}
                        mostrarNome={o.docentesLink.length > 1}
                      />
                    ))}
                  </div>
                </td>
              )}
              {colunaBaixar && (
                <td data-label="Baixar PDF" className="px-4 py-3 text-center">
                  {podeEditar && (
                    <CelulaBaixar
                      ofertaId={o.id}
                      componente={o.componente}
                      status={o.status}
                    />
                  )}
                </td>
              )}
              {colunaAssinatura && (
                <td data-label="Plano assinado" className="px-4 py-3 text-center">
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
              {modoAprovacao && (
                <td data-label="Aprovação" className="px-4 py-3 text-center">
                  {podeEditar && (
                    <CelulaAprovacao
                      ofertaId={o.id}
                      componente={o.componente}
                      status={o.status}
                    />
                  )}
                </td>
              )}
            </tr>
            );
          })}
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
    {/* Botões em massa: ficam nos painéis da barra do modo edição. */}
    {podeEditar &&
      slotLink &&
      createPortal(
        <div className="flex flex-wrap items-center gap-2">
          {/* Hover no botão realça as linhas que receberão o link. */}
          <div
            onMouseEnter={() => setRealceFaltantes(true)}
            onMouseLeave={() => setRealceFaltantes(false)}
          >
            <BotaoEnviarTodos
              cursoId={cursoId}
              semestreId={semestreId}
              quantidade={pendentesLink}
              destinatarios={linhas
                .filter(podeReceberLink)
                .map((o) => ({ disciplina: o.componente, docentes: o.docentes }))}
            />
          </div>
          <BotaoEnviarSelecionados
            cursoId={cursoId}
            semestreId={semestreId}
            ofertaIds={idsSelecionadosLink}
            destinatarios={linhas
              .filter((o) => idsSelecionadosLink.includes(o.id))
              .map((o) => ({ disciplina: o.componente, docentes: o.docentes }))}
          />
          <BotaoEnviarLembrete
            cursoId={cursoId}
            semestreId={semestreId}
            quantidade={linhas.filter(podeReceberLembrete).length}
            destinatarios={linhas
              .filter(podeReceberLembrete)
              .map((o) => ({ disciplina: o.componente, docentes: o.docentes }))}
          />
        </div>,
        slotLink,
      )}
    {colunaRevisores &&
      slotAtribuicao &&
      createPortal(
        <div className="flex flex-wrap items-center gap-2">
          <Botao
            tom={destacarSalvar ? "confirmar" : "confirmar-hover"}
            onClick={() => setConfirmandoRevisores(true)}
            disabled={salvandoRevisores || alteracoesRevisores.length === 0}
            aria-busy={salvandoRevisores}
          >
            {salvandoRevisores ? "Salvando…" : "Salvar Atribuições"}
          </Botao>
          <Botao
            tom={destacarSalvar ? "critico" : "critico-hover"}
            onClick={() => setRascunhoRevisores({})}
            disabled={salvandoRevisores || alteracoesRevisores.length === 0}
          >
            Descartar
          </Botao>
        </div>,
        slotAtribuicao,
      )}
    {colunaRevisores &&
      slotSorteio &&
      createPortal(
        <div className="mx-auto w-full max-w-xl">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-ufsj-gray">
                <th className="w-8 py-0.5 font-medium" />
                <th className="py-0.5 font-medium">Membro</th>
                <th className="py-0.5 font-medium">Papel</th>
                <th className="py-0.5 text-right font-medium">Análises no semestre</th>
              </tr>
            </thead>
            <tbody>
              {opcoesRevisor.map((p) => (
                <tr key={p.id} className="border-t border-ufsj-gray/20">
                  <td className="py-0.5">
                    <input
                      type="checkbox"
                      id={`sorteio-${p.id}`}
                      checked={!excluidosSorteio.has(p.id)}
                      onChange={() => alternarParticipante(p.id)}
                      className="accent-ufsj-red"
                    />
                  </td>
                  <td className="py-0.5">
                    <label htmlFor={`sorteio-${p.id}`} className="cursor-pointer">
                      {p.nome}
                    </label>
                  </td>
                  <td className="py-0.5 text-ufsj-gray">{p.detalhe}</td>
                  <td
                    className="py-0.5 text-right tabular-nums"
                    title="Análises atribuídas no semestre (gravadas + rascunho)"
                  >
                    {cargaAtual.get(p.id) ?? 0}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
            <Botao
              tom="confirmar-hover"
              onClick={sortearAnalises}
              disabled={
                salvandoRevisores ||
                participantes.length === 0 ||
                alvoSorteio.length === 0
              }
            >
              Sortear
            </Botao>
            <span className="text-xs text-ufsj-gray">
              {alvoSorteio.length === 0
                ? "Nenhum plano sem analista para sortear."
                : `${alvoSorteio.length} plano(s) sem analista · ${participantes.length} participante(s)`}
            </span>
          </div>
        </div>,
        slotSorteio,
      )}
    {confirmandoRevisores && (
      <ModalConfirmacao
        titulo="Salvar atribuições de análise?"
        rotuloConfirmar="Salvar atribuições"
        tomConfirmar="confirmar"
        onCancelar={() => setConfirmandoRevisores(false)}
        onConfirmar={salvarRevisores}
      >
        As atribuições de {alteracoesRevisores.length} plano(s) serão salvas.
        {nomesAvisados.length > 0 && (
          <>
            {" "}
            Os membros atribuídos ({nomesAvisados.join(", ")}) receberão um
            e-mail com um link para acessar a área de análise do FAC no
            semestre {semestreRotulo}; se não estiverem conectados, o link
            pedirá o login antes.
          </>
        )}
      </ModalConfirmacao>
    )}
    {toast}
    <AvisoAlteracoesPendentes />
    {podeEditar &&
      slotBaixar &&
      createPortal(
        <div className="flex flex-wrap items-center gap-2">
          {/* Hover nos botões realça as linhas que serão baixadas. */}
          <div
            onMouseEnter={() => setRealceBaixar("todos")}
            onMouseLeave={() => setRealceBaixar(null)}
          >
            <BotaoColetarTodos
              cursoId={cursoId}
              semestreId={semestreId}
              cursoSigla={cursoSigla}
              quantidade={validados}
            />
          </div>
          <div
            onMouseEnter={() => setRealceBaixar("nao_coletados")}
            onMouseLeave={() => setRealceBaixar(null)}
          >
            <BotaoColetarNaoColetados
              cursoId={cursoId}
              semestreId={semestreId}
              cursoSigla={cursoSigla}
              quantidade={naoColetados}
            />
          </div>
          <div
            onMouseEnter={() => setRealceBaixar("selecionados")}
            onMouseLeave={() => setRealceBaixar(null)}
          >
            <BotaoColetarSelecionados
              cursoId={cursoId}
              semestreId={semestreId}
              cursoSigla={cursoSigla}
              ofertaIds={idsSelecionadosAssinatura}
            />
          </div>
        </div>,
        slotBaixar,
      )}
    {podeEditar &&
      slotAprovacao &&
      createPortal(
        <div className="flex flex-wrap items-center gap-2">
          <BotaoAprovarTodos
            cursoId={cursoId}
            semestreId={semestreId}
            nomes={linhas.filter(podeSerAprovado).map((o) => o.componente)}
            aoAprovar={() => setSelecionadosAprovacao(new Set())}
          />
          <BotaoAprovarSelecionados
            cursoId={cursoId}
            semestreId={semestreId}
            ofertaIds={idsSelecionadosAprovacao}
            nomes={linhas
              .filter((o) => idsSelecionadosAprovacao.includes(o.id))
              .map((o) => o.componente)}
            aoAprovar={() => setSelecionadosAprovacao(new Set())}
          />
        </div>,
        slotAprovacao,
      )}
    {podeEditar &&
      slotFinalizados &&
      createPortal(
        <div className="flex flex-wrap items-center gap-2">
          {/* Hover nos botões realça as linhas que entrarão no ZIP. */}
          <div
            onMouseEnter={() => setRealceFinalizados("todos")}
            onMouseLeave={() => setRealceFinalizados(null)}
          >
            <BotaoBaixarTodosFinalizados
              cursoSigla={cursoSigla}
              semestreId={semestreId}
              quantidade={assinados}
            />
          </div>
          <div
            onMouseEnter={() => setRealceFinalizados("selecionados")}
            onMouseLeave={() => setRealceFinalizados(null)}
          >
            <BotaoBaixarFinalizadosSelecionados
              cursoSigla={cursoSigla}
              semestreId={semestreId}
              ofertaIds={idsSelecionadosFinalizados}
            />
          </div>
        </div>,
        slotFinalizados,
      )}
    {podeReiniciar &&
      slotReinicio &&
      createPortal(
        <div className="flex flex-wrap items-center gap-2">
          {/* Hover nos botões realça as linhas que serão reinicializadas. */}
          <div
            onMouseEnter={() => setRealceReinicio("todos")}
            onMouseLeave={() => setRealceReinicio(null)}
          >
            <BotaoReinicializarTodos
              cursoId={cursoId}
              semestreId={semestreId}
              quantidade={reinicializaveis}
              afetados={linhas
                .filter(podeSerReinicializado)
                .map((o) => ({ disciplina: o.componente, docentes: o.docentes }))}
            />
          </div>
          <div
            onMouseEnter={() => setRealceReinicio("selecionados")}
            onMouseLeave={() => setRealceReinicio(null)}
          >
            <BotaoReinicializarSelecionados
              cursoId={cursoId}
              semestreId={semestreId}
              ofertaIds={idsSelecionadosReinicio}
              afetados={linhas
                .filter((o) => idsSelecionadosReinicio.includes(o.id))
                .map((o) => ({ disciplina: o.componente, docentes: o.docentes }))}
            />
          </div>
        </div>,
        slotReinicio,
      )}
    {revisando && (
      <RevisaoModal
        assinadoEm={revisando.assinado?.enviadoEm ?? null}
        ofertaId={revisando.id}
        componente={revisando.componente}
        docentes={revisando.docentes}
        status={revisando.status}
        banner={revisando.statusBanner}
        bannerCls={revisando.statusBannerCls}
        onClose={() => setRevisando(null)}
      />
    )}
    </>
  );
}
