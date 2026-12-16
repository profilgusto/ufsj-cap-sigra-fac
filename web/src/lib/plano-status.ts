import type { StatusOferta } from "@/db/schema";

/**
 * Status do PROCESSO do plano de ensino (visão da coordenação). Derivado do
 * `status` da oferta somado aos carimbos de cada marco: três etapas da tela não
 * têm status próprio no banco e nascem da combinação dos carimbos —
 * "Rascunho rev. salvo" e "Revisão submetida" (ida e volta dentro de
 * `em_revisao`/`aguardando_revisao`) e "Plano finalizado" (PDF assinado já
 * arquivado, que não muda o status da oferta).
 * `ordem` (0–11) alimenta a ordenação e os chips de filtro da tabela.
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
 * Paleta dos chips: uma cor por grupo de etapas, na ordem do arco-íris, do
 * início ao fim do processo (os mesmos grupos de `GRUPOS_PLANO`).
 * vermelho → aguardando link; laranja → com o docente; amarelo → aguardando
 * análise; verde → validado; azul claro → aprovado; azul escuro → coletado
 * para assinatura; roxo → finalizado (plano assinado arquivado).
 */
const CLS = {
  vermelho: "bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-300",
  laranja:
    "bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-300",
  amarelo:
    "bg-yellow-100 text-yellow-800 dark:bg-yellow-500/20 dark:text-yellow-300",
  verde:
    "bg-green-100 text-green-800 dark:bg-green-500/20 dark:text-green-300",
  azulClaro: "bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300",
  azulEscuro:
    "bg-blue-200 text-blue-900 dark:bg-blue-500/35 dark:text-blue-200",
  roxo:
    "bg-purple-100 text-purple-800 dark:bg-purple-500/20 dark:text-purple-300",
} as const;

/**
 * Etapas em que o plano já está validado pelo revisor: edição fechada para o
 * docente. Aprovar e coletar para assinatura não desfazem isso — só avançam o
 * trâmite. (O PDF oficial é mais restrito: ver `planoAprovado`.)
 */
export function planoFinalizado(status: StatusOferta): boolean {
  return (
    status === "finalizado" ||
    status === "aprovado" ||
    status === "coletado_assinatura"
  );
}

/**
 * Etapas em que o plano já foi APROVADO (em reunião de colegiado): só a partir
 * daqui existe o PDF oficial (sem tarja "preliminar") e a coleta para assinatura.
 */
export function planoAprovado(status: StatusOferta): boolean {
  return status === "aprovado" || status === "coletado_assinatura";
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
  { ordem: 9, rotulo: "Plano aprovado" },
  { ordem: 10, rotulo: "Coletado p/ assinatura" },
  { ordem: 11, rotulo: "Plano finalizado" },
] as const;

/**
 * Grupos das estatísticas da página, um por família de cor dos chips (ver
 * `CLS`). `ordens` são as etapas de `ETAPAS_PLANO` que entram no grupo; juntos
 * os grupos cobrem todas as etapas, então a soma deles é o total de planos.
 * `barra` é o tom cheio do segmento da barra (o chip usa o tom claro).
 */
export const GRUPOS_PLANO = [
  { rotulo: "Aguardando link", ordens: [0], barra: "bg-red-400" },
  {
    rotulo: "Com o docente",
    ordens: [1, 2, 3, 4, 5],
    barra: "bg-orange-400",
  },
  { rotulo: "Aguardando análise", ordens: [6, 7], barra: "bg-yellow-400" },
  { rotulo: "Validado", ordens: [8], barra: "bg-green-500" },
  { rotulo: "Aprovado", ordens: [9], barra: "bg-sky-400" },
  { rotulo: "Coletado p/ assinatura", ordens: [10], barra: "bg-blue-700" },
  { rotulo: "Finalizado", ordens: [11], barra: "bg-purple-500" },
] as const;

/** Carimbos relevantes de uma oferta para compor o status exibido. */
export type CarimbosPlano = {
  linkEnviadoEm: Date | null;
  linkAbertoEm: Date | null;
  rascunhoSalvoEm: Date | null;
  submetidoEm: Date | null;
  /** Última ação do revisor: devolução (em_revisao) ou validação (finalizado). */
  revisaoAtualizadaEm: Date | null;
  /** Aprovação do plano validado (status `aprovado`). */
  aprovadoEm: Date | null;
  coletadoEm: Date | null;
  /** Envio do PDF assinado, quando já arquivado. */
  assinadoEm: Date | null;
};

/**
 * Faixa de status do modal de revisão, na cor do chip correspondente (mesma
 * família de cores, em tom claro/escuro). Classes literais para o Tailwind.
 */
const BANNER: Record<string, string> = {
  [CLS.vermelho]:
    "border-red-300 bg-red-50 text-red-800 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300",
  [CLS.laranja]:
    "border-orange-300 bg-orange-50 text-orange-800 dark:border-orange-500/40 dark:bg-orange-500/10 dark:text-orange-300",
  [CLS.amarelo]:
    "border-yellow-300 bg-yellow-50 text-yellow-800 dark:border-yellow-500/40 dark:bg-yellow-500/10 dark:text-yellow-300",
  [CLS.verde]:
    "border-green-300 bg-green-50 text-green-800 dark:border-green-500/40 dark:bg-green-500/10 dark:text-green-300",
  [CLS.azulClaro]:
    "border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-500/40 dark:bg-sky-500/10 dark:text-sky-300",
  [CLS.azulEscuro]:
    "border-blue-400 bg-blue-100 text-blue-900 dark:border-blue-500/50 dark:bg-blue-500/20 dark:text-blue-200",
  [CLS.roxo]:
    "border-purple-300 bg-purple-50 text-purple-800 dark:border-purple-500/40 dark:bg-purple-500/10 dark:text-purple-300",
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
      return `Plano validado${quando}. Aguardando a aprovação em reunião de colegiado (modo “Aprovação” da tabela).`;
    case 9:
      return `Plano aprovado${quando}. O PDF oficial pode ser baixado no modo “Baixar Aprovados em PDF” da tabela.`;
    case 10:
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
        cls: CLS.laranja,
        ordem: 1,
      };
    case "link_aberto":
      return {
        texto: "Link aberto",
        detalhe: em(carimbos.linkAbertoEm),
        cls: CLS.laranja,
        ordem: 2,
      };
    case "em_preenchimento":
      return {
        texto: "Rascunho salvo",
        detalhe: em(carimbos.rascunhoSalvoEm),
        cls: CLS.laranja,
        ordem: 3,
      };
    case "aguardando_revisao":
      // Já houve devolução → o que chegou agora é a resposta do docente à
      // revisão; sem devolução anterior é a primeira submissão do plano.
      return carimbos.revisaoAtualizadaEm
        ? {
            texto: "Revisão submetida",
            detalhe: em(carimbos.submetidoEm),
            cls: CLS.amarelo,
            ordem: 7,
          }
        : {
            texto: "Plano submetido",
            detalhe: em(carimbos.submetidoEm),
            cls: CLS.amarelo,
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
            cls: CLS.laranja,
            ordem: 5,
          }
        : {
            texto: "Revisão solicitada",
            detalhe: em(revisaoAtualizadaEm),
            cls: CLS.laranja,
            ordem: 4,
          };
    }
    case "finalizado":
      return {
        texto: "Plano validado",
        detalhe: em(carimbos.revisaoAtualizadaEm),
        cls: CLS.verde,
        ordem: 8,
      };
    case "aprovado":
      return {
        texto: "Plano aprovado",
        detalhe: em(carimbos.aprovadoEm),
        cls: CLS.azulClaro,
        ordem: 9,
      };
    case "coletado_assinatura":
      // O PDF assinado não muda o status da oferta — é o carimbo do arquivo
      // que fecha o processo na tela.
      return carimbos.assinadoEm
        ? {
            texto: "Plano finalizado",
            detalhe: em(carimbos.assinadoEm),
            cls: CLS.roxo,
            ordem: 11,
          }
        : {
            texto: "Coletado para assinatura",
            detalhe: em(carimbos.coletadoEm),
            cls: CLS.azulEscuro,
            ordem: 10,
          };
  }
}
