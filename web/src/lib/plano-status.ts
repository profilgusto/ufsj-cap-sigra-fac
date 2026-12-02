import type { StatusOferta } from "@/db/schema";

/**
 * Status do PROCESSO do plano de ensino (visão da coordenação). Derivado do
 * `status` da oferta somado aos carimbos de cada marco: três etapas da tela não
 * têm status próprio no banco e nascem da combinação dos carimbos —
 * "Rascunho rev. salvo" e "Revisão submetida" (ida e volta dentro de
 * `em_revisao`/`aguardando_revisao`) e "Plano assinado" (PDF assinado já
 * arquivado, que não muda o status da oferta).
 * `ordem` (0–10) alimenta a ordenação e os chips de filtro da tabela.
 */
export type StatusPlano = {
  texto: string;
  /** Data/hora do marco da etapa, em linha própria dentro do chip. */
  detalhe: string | null;
  cls: string;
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
  { ordem: 4, rotulo: "Plano submetido" },
  { ordem: 5, rotulo: "Revisão solicitada" },
  { ordem: 6, rotulo: "Rascunho rev. salvo" },
  { ordem: 7, rotulo: "Revisão submetida" },
  { ordem: 8, rotulo: "Plano validado" },
  { ordem: 9, rotulo: "Coletado p/ assinatura" },
  { ordem: 10, rotulo: "Plano assinado" },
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

export function statusPlano(
  status: StatusOferta,
  carimbos: CarimbosPlano,
): StatusPlano {
  const em = (d: Date | null) => (d ? formatarDataHora(d) : null);
  switch (status) {
    case "aguardando_link":
      // Cabe ao FAC enviar o link para o preenchimento começar.
      return {
        texto: "Aguardando envio do link",
        detalhe: null,
        cls: CLS.ambar,
        ordem: 0,
      };
    case "link_enviado":
      return {
        texto: "Link enviado",
        detalhe: em(carimbos.linkEnviadoEm),
        cls: CLS.ceu,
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
        cls: CLS.indigo,
        ordem: 3,
      };
    case "aguardando_revisao":
      // Já houve devolução → o que chegou agora é a resposta do docente à
      // revisão; sem devolução anterior é a primeira submissão do plano.
      return carimbos.revisaoAtualizadaEm
        ? {
            texto: "Revisão submetida",
            detalhe: em(carimbos.submetidoEm),
            cls: CLS.vermelho,
            ordem: 7,
          }
        : {
            texto: "Plano submetido",
            detalhe: em(carimbos.submetidoEm),
            cls: CLS.laranja,
            ordem: 4,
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
            cls: CLS.roxo,
            ordem: 6,
          }
        : {
            texto: "Revisão solicitada",
            detalhe: em(revisaoAtualizadaEm),
            cls: CLS.violeta,
            ordem: 5,
          };
    }
    case "finalizado":
      return {
        texto: "Plano validado",
        detalhe: em(carimbos.revisaoAtualizadaEm),
        cls: CLS.verde,
        ordem: 8,
      };
    case "coletado_assinatura":
      // O PDF assinado não muda o status da oferta — é o carimbo do arquivo
      // que fecha o processo na tela.
      return carimbos.assinadoEm
        ? {
            texto: "Plano assinado",
            detalhe: em(carimbos.assinadoEm),
            cls: CLS.esmeraldaForte,
            ordem: 10,
          }
        : {
            texto: "Coletado para assinatura",
            detalhe: em(carimbos.coletadoEm),
            cls: CLS.esmeralda,
            ordem: 9,
          };
  }
}
