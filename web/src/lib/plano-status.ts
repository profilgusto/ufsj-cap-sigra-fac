import type { StatusOferta } from "@/db/schema";

/**
 * Status do PROCESSO do plano de ensino (visão da coordenação). Derivado do
 * `status` da oferta somado aos carimbos de cada marco: três etapas da tela não
 * têm status próprio no banco e nascem da combinação dos carimbos —
 * "Rascunho rev. salvo" e "Revisão submetida" (ida e volta dentro de
 * `em_revisao`/`aguardando_revisao`) e "Plano finalizado" (PDF assinado já
 * arquivado, que não muda o status da oferta).
 * `ordem` (0–10) alimenta a ordenação e os chips de filtro da tabela.
 */
export type StatusPlano = {
  texto: string;
  /** Data/hora do marco da etapa, em linha própria dentro do chip. */
  detalhe: string | null;
  cls: string;
  /** Mensagem da faixa de status no modal de revisão. */
  banner: string;
  /** Classes da faixa, na cor do chip. */
  bannerCls: string;
  ordem: number;
};

/**
 * Paleta dos chips por QUEM precisa agir, não pela etapa em si:
 * - quente (âmbar → laranja → vermelho): a bola está com o FAC;
 * - fria (céu → azul → índigo → violeta → roxo): esperando o docente;
 * - verde: trilha de conclusão, em que não há mais nada a preencher/revisar.
 * Dentro de cada faixa o tom escurece conforme o processo avança.
 */
const CLS = {
  // Ação do FAC.
  ambar: "bg-amber-100 text-amber-800",
  laranja: "bg-orange-100 text-orange-800",
  vermelho: "bg-red-100 text-red-800",
  // Concluído, mas aguardando a assinatura (laranja mais forte que "laranja",
  // para não se confundir com "Plano submetido").
  laranjaForte: "bg-orange-200 text-orange-900",
  // Ação do docente.
  ceu: "bg-sky-100 text-sky-800",
  azul: "bg-blue-100 text-blue-800",
  indigo: "bg-indigo-100 text-indigo-800",
  violeta: "bg-violet-100 text-violet-800",
  roxo: "bg-purple-100 text-purple-800",
  // Concluído.
  verde: "bg-green-100 text-green-800",
  esmeralda: "bg-emerald-100 text-emerald-800",
  esmeraldaForte: "bg-emerald-200 text-emerald-900",
} as const;

/**
 * Etapas em que o plano já está validado pelo revisor: PDF oficial (sem tarja
 * "preliminar") e edição fechada para o docente. Coletar para assinatura não
 * desfaz nada disso — só carimba que o PDF já saiu para as assinaturas.
 */
export function planoFinalizado(status: StatusOferta): boolean {
  return status === "finalizado" || status === "coletado_assinatura";
}

/**
 * O docente já submeteu o plano ao menos uma vez → há conteúdo para revisar e
 * PDF para gerar. Antes disso o plano só tem histórico (link enviado, aberto,
 * rascunho salvo).
 */
export function planoSubmetido(status: StatusOferta): boolean {
  return (
    status === "aguardando_revisao" ||
    status === "em_revisao" ||
    planoFinalizado(status)
  );
}

/** "06/08/2026 às 14:30" — data e hora do marco, sempre em Brasília. */
function formatarDataHora(d: Date): string {
  const data = d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const hora = d.toLocaleTimeString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${data} às ${hora}`;
}

/**
 * Etapas do processo na ordem do fluxo — fonte única do `ordem` usado para
 * ordenar a coluna Status e montar os chips de filtro da tabela.
 */
export const ETAPAS_PLANO = [
  { ordem: 0, rotulo: "Aguardando link" },
  { ordem: 1, rotulo: "Link enviado" },
  { ordem: 2, rotulo: "Link aberto" },
  { ordem: 3, rotulo: "Rascunho salvo" },
  { ordem: 4, rotulo: "Revisão solicitada" },
  { ordem: 5, rotulo: "Rascunho rev. salvo" },
  { ordem: 6, rotulo: "Plano submetido" },
  { ordem: 7, rotulo: "Revisão submetida" },
  { ordem: 8, rotulo: "Plano validado" },
  { ordem: 9, rotulo: "Coletado p/ assinatura" },
  { ordem: 10, rotulo: "Plano finalizado" },
] as const;

/** Carimbos relevantes de uma oferta para compor o status exibido. */
export type CarimbosPlano = {
  linkEnviadoEm: Date | null;
  linkAbertoEm: Date | null;
  rascunhoSalvoEm: Date | null;
  submetidoEm: Date | null;
  /** Última ação do revisor: devolução (em_revisao) ou validação (finalizado). */
  revisaoAtualizadaEm: Date | null;
  coletadoEm: Date | null;
  /** Envio do PDF assinado, quando já arquivado. */
  assinadoEm: Date | null;
};

/**
 * Faixa de status do modal de revisão, na cor do chip correspondente (mesma
 * família de cores, em tom claro/escuro). Classes literais para o Tailwind.
 */
const BANNER: Record<string, string> = {
  [CLS.ambar]:
    "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300",
  [CLS.laranja]:
    "border-orange-300 bg-orange-50 text-orange-800 dark:border-orange-500/40 dark:bg-orange-500/10 dark:text-orange-300",
  [CLS.vermelho]:
    "border-red-300 bg-red-50 text-red-800 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300",
  [CLS.laranjaForte]:
    "border-orange-400 bg-orange-100 text-orange-900 dark:border-orange-500/50 dark:bg-orange-500/20 dark:text-orange-200",
  [CLS.ceu]:
    "border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-500/40 dark:bg-sky-500/10 dark:text-sky-300",
  [CLS.azul]:
    "border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-500/40 dark:bg-blue-500/10 dark:text-blue-300",
  [CLS.indigo]:
    "border-indigo-300 bg-indigo-50 text-indigo-800 dark:border-indigo-500/40 dark:bg-indigo-500/10 dark:text-indigo-300",
  [CLS.violeta]:
    "border-violet-300 bg-violet-50 text-violet-800 dark:border-violet-500/40 dark:bg-violet-500/10 dark:text-violet-300",
  [CLS.roxo]:
    "border-purple-300 bg-purple-50 text-purple-800 dark:border-purple-500/40 dark:bg-purple-500/10 dark:text-purple-300",
  [CLS.verde]:
    "border-green-300 bg-green-50 text-green-800 dark:border-green-500/40 dark:bg-green-500/10 dark:text-green-300",
  [CLS.esmeralda]:
    "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-300",
  [CLS.esmeraldaForte]:
    "border-emerald-400 bg-emerald-100 text-emerald-900 dark:border-emerald-500/50 dark:bg-emerald-500/20 dark:text-emerald-200",
};

/** Mensagem da faixa de status do modal, por etapa (`ordem`). */
function mensagemBanner(ordem: number, detalhe: string | null): string {
  const quando = detalhe ? ` em ${detalhe}` : "";
  switch (ordem) {
    case 0:
      return "Aguardando o envio do link de preenchimento ao docente.";
    case 1:
      return `Link enviado${quando}. Aguardando o docente abrir e preencher o plano.`;
    case 2:
      return `Link aberto pelo docente${quando}. Aguardando o preenchimento do plano.`;
    case 3:
      return `Rascunho salvo${quando}. O docente ainda não submeteu o plano.`;
    case 4:
      return `Revisão solicitada${quando} — aguardando o docente aplicar os ajustes e reenviar.`;
    case 5:
      return `Docente salvou um rascunho da revisão${quando}, mas ainda não reenviou o plano.`;
    case 6:
      return `Plano submetido${quando} — aguardando análise.`;
    case 7:
      return `Revisão submetida${quando} — aguardando nova análise.`;
    case 8:
      return `Plano validado${quando}. O PDF oficial pode ser baixado no modo “Baixar Validado em PDF” da tabela.`;
    case 9:
      return `Plano coletado para assinatura${quando}. Aguardando o PDF assinado.`;
    default:
      return `Plano assinado e finalizado${quando}.`;
  }
}

export function statusPlano(
  status: StatusOferta,
  carimbos: CarimbosPlano,
): StatusPlano {
  const s = calcularStatus(status, carimbos);
  return {
    ...s,
    banner: mensagemBanner(s.ordem, s.detalhe),
    bannerCls: BANNER[s.cls] ?? "",
  };
}

function calcularStatus(
  status: StatusOferta,
  carimbos: CarimbosPlano,
): Omit<StatusPlano, "banner" | "bannerCls"> {
  const em = (d: Date | null) => (d ? formatarDataHora(d) : null);
  switch (status) {
    case "aguardando_link":
      // Cabe ao FAC enviar o link para o preenchimento começar.
      return {
        texto: "Aguardando envio do link",
        detalhe: null,
        cls: CLS.vermelho,
        ordem: 0,
      };
    case "link_enviado":
      return {
        texto: "Link enviado",
        detalhe: em(carimbos.linkEnviadoEm),
        cls: CLS.azul,
        ordem: 1,
      };
    case "link_aberto":
      return {
        texto: "Link aberto",
        detalhe: em(carimbos.linkAbertoEm),
        cls: CLS.azul,
        ordem: 2,
      };
    case "em_preenchimento":
      return {
        texto: "Rascunho salvo",
        detalhe: em(carimbos.rascunhoSalvoEm),
        cls: CLS.azul,
        ordem: 3,
      };
    case "aguardando_revisao":
      // Já houve devolução → o que chegou agora é a resposta do docente à
      // revisão; sem devolução anterior é a primeira submissão do plano.
      return carimbos.revisaoAtualizadaEm
        ? {
            texto: "Revisão submetida",
            detalhe: em(carimbos.submetidoEm),
            cls: CLS.ambar,
            ordem: 7,
          }
        : {
            texto: "Plano submetido",
            detalhe: em(carimbos.submetidoEm),
            cls: CLS.ambar,
            ordem: 6,
          };
    case "em_revisao": {
      // Rascunho salvo DEPOIS da devolução: o docente já está mexendo no plano
      // devolvido, mas ainda não reenviou.
      const { rascunhoSalvoEm, revisaoAtualizadaEm } = carimbos;
      const mexendo =
        rascunhoSalvoEm !== null &&
        revisaoAtualizadaEm !== null &&
        rascunhoSalvoEm > revisaoAtualizadaEm;
      return mexendo
        ? {
            texto: "Rascunho rev. salvo",
            detalhe: em(rascunhoSalvoEm),
            cls: CLS.azul,
            ordem: 5,
          }
        : {
            texto: "Revisão solicitada",
            detalhe: em(revisaoAtualizadaEm),
            cls: CLS.azul,
            ordem: 4,
          };
    }
    case "finalizado":
      return {
        texto: "Plano validado",
        detalhe: em(carimbos.revisaoAtualizadaEm),
        cls: CLS.laranja,
        ordem: 8,
      };
    case "coletado_assinatura":
      // O PDF assinado não muda o status da oferta — é o carimbo do arquivo
      // que fecha o processo na tela.
      return carimbos.assinadoEm
        ? {
            texto: "Plano finalizado",
            detalhe: em(carimbos.assinadoEm),
            cls: CLS.esmeraldaForte,
            ordem: 10,
          }
        : {
            texto: "Coletado para assinatura",
            detalhe: em(carimbos.coletadoEm),
            cls: CLS.laranja,
            ordem: 9,
          };
  }
}
