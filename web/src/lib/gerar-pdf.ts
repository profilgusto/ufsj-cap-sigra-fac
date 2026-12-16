import { and, asc, eq, gt, inArray } from "drizzle-orm";
import { db, tables } from "@/db";
import type { StatusOferta } from "@/db/schema";
import { cursoUsaCompetencias } from "@/lib/competencias";
import { formatarNomeProprio } from "@/lib/nome";
import {
  montarHtmlPlano,
  type DadosPlano,
  type EventoPlano,
} from "@/lib/plano-html";
import { planoAprovado } from "@/lib/plano-status";
import { sufixoTurmaOferta } from "@/lib/oferta";

const PDF_WORKER_URL = process.env.PDF_WORKER_URL ?? "http://localhost:4000";

/**
 * Enquanto o plano não é APROVADO, todo PDF sai como preliminar (com a tarja
 * "PLANO DE ENSINO PRELIMINAR") — inclusive o já validado pelo revisor, que
 * ainda aguarda a reunião de colegiado. Só os status "aprovado" e
 * "coletado_assinatura" produzem a versão oficial, sem a tarja.
 */
function ehPreliminar(status: StatusOferta): boolean {
  return !planoAprovado(status);
}

/** Dados de uma oferta + o status, que decide se o PDF é preliminar ou oficial. */
export type DadosComStatus = { dados: DadosPlano; status: StatusOferta };

/** Reúne todos os campos (fixos + variáveis + especiais) de uma oferta. */
export async function coletarDadosPlano(
  ofertaId: string,
): Promise<DadosComStatus | null> {
  const [row] = await db
    .select({
      oferta: tables.oferta,
      disciplina: tables.disciplina,
      semestre: tables.semestre,
      // Branding do curso, congelado no snapshot do PDF (disciplina→ppc→curso).
      curso: tables.curso,
    })
    .from(tables.oferta)
    .innerJoin(tables.disciplina, eq(tables.oferta.disciplinaId, tables.disciplina.id))
    .innerJoin(tables.semestre, eq(tables.oferta.semestreId, tables.semestre.id))
    .innerJoin(tables.ppc, eq(tables.disciplina.ppcId, tables.ppc.id))
    .innerJoin(tables.curso, eq(tables.ppc.cursoId, tables.curso.id))
    .where(eq(tables.oferta.id, ofertaId));
  if (!row) return null;

  const docentes = await db
    .select({ nome: tables.professor.nome })
    .from(tables.ofertaProfessor)
    .innerJoin(
      tables.professor,
      eq(tables.ofertaProfessor.professorId, tables.professor.id),
    )
    .where(eq(tables.ofertaProfessor.ofertaId, ofertaId))
    .orderBy(asc(tables.professor.nome));

  const { disciplina: d, semestre: s, oferta: o, curso: c } = row;
  const turma = await sufixoTurmaOferta(ofertaId);
  const dados: DadosPlano = {
    curso: {
      nome: c.nome,
      nomeCoordenadoria: c.nomeCoordenadoria,
      nomeCoordenador: c.nomeCoordenador,
    },
    disciplina: `${d.componenteCurricular}${turma}`,
    periodo: d.periodo,
    curriculo: d.curriculo,
    unidadeAcademica: d.unidadeAcademica,
    grau: d.grau,
    preRequisito: d.preRequisito,
    correquisito: d.correquisito,
    chTotal: d.chTotal,
    chTeorica: d.chTeorica,
    chPratica: d.chPratica,
    ementa: d.ementa,
    objetivos: d.objetivos,
    bibliografiaBasica: d.bibliografiaBasica,
    bibliografiaComplementar: d.bibliografiaComplementar,
    ...(cursoUsaCompetencias(c.sigla, d)
      ? { competenciasHabilidades: o.competenciasHabilidades ?? "" }
      : {}),
    conteudoProgramatico: o.conteudoProgramatico ?? "",
    metodologiaEnsino: o.metodologiaEnsino ?? "",
    controleFreqAvaliacao: o.controleFreqAvaliacao ?? "",
    docentes: docentes.map((doc) => doc.nome),
    ano: s.ano,
    semestre: s.numero,
  };
  return { dados, status: o.status };
}

/** Ordinal feminino curto para as submissões repetidas ("1ª", "2ª", …). */
function ordinal(n: number): string {
  return `${n}ª`;
}

/**
 * Marcos do trâmite do plano, na ordem em que aconteceram, lidos da trilha de
 * auditoria — a oferta só guarda o carimbo do ÚLTIMO envio e da última ação do
 * revisor, então é o log que sabe distinguir a 1ª da 2ª submissão.
 */
export async function historicoPlano(ofertaId: string): Promise<EventoPlano[]> {
  // Reinicializar o preenchimento zera o histórico: o trâmite anterior não
  // descreve mais este plano. O log de atividade continua intacto (é
  // só-leitura) — o carimbo da oferta apenas corta o que entra no histórico.
  const [o] = await db
    .select({ reinicializadoEm: tables.oferta.reinicializadoEm })
    .from(tables.oferta)
    .where(eq(tables.oferta.id, ofertaId));

  const linhas = await db
    .select({ acao: tables.logAtividade.acao, criadoEm: tables.logAtividade.criadoEm })
    .from(tables.logAtividade)
    .where(
      and(
        eq(tables.logAtividade.entidade, "oferta"),
        eq(tables.logAtividade.entidadeId, ofertaId),
        inArray(tables.logAtividade.acao, [
          "plano.enviado",
          "plano.devolvido",
          "plano.finalizado",
          "plano.aprovado",
        ]),
        ...(o?.reinicializadoEm
          ? [gt(tables.logAtividade.criadoEm, o.reinicializadoEm)]
          : []),
      ),
    )
    .orderBy(asc(tables.logAtividade.criadoEm));

  let submissoes = 0;
  return linhas.map(({ acao, criadoEm }) => {
    const evento =
      acao === "plano.enviado"
        ? `${ordinal(++submissoes)} submissão`
        : acao === "plano.devolvido"
          ? "Solicitação de revisão"
          : acao === "plano.aprovado"
            ? "Plano aprovado"
            : "Plano validado";
    return { evento, data: criadoEm.toISOString() };
  });
}

/** Renderiza o HTML no pdf-worker (Chromium) e retorna os bytes do PDF. */
export async function renderizarPdf(
  dados: DadosPlano,
  opts: { preliminar?: boolean; historico?: EventoPlano[] } = {},
): Promise<Buffer> {
  const res = await fetch(`${PDF_WORKER_URL}/render`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      html: montarHtmlPlano(dados, {
        preliminar: opts.preliminar,
        historico: opts.historico,
      }),
      footer: true,
    }),
  });
  if (!res.ok) {
    throw new Error(`pdf-worker: HTTP ${res.status} — ${await res.text()}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

/**
 * Um bloco do nome do arquivo: sai o que os sistemas de arquivos não aceitam
 * e os espaços repetidos são reduzidos a um. Acentos ficam.
 */
function blocoNome(texto: string): string {
  return texto
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Nome com que o PDF chega ao usuário:
 * `<ANO>-<SEMESTRE> - <Nome da Disciplina> - <Primeiro> <Último>.pdf`
 * (ex.: `2026-1 - Automação Industrial - Filipe Rocha.pdf`). Do docente entram
 * só o primeiro e o último nome; com mais de um na oferta usa-se o primeiro da
 * lista (ordenada por nome), e sem nenhum o terceiro bloco é omitido.
 */
export function nomeArquivoPlano(dados: DadosPlano): string {
  const blocos = [`${dados.ano}-${dados.semestre}`, blocoNome(dados.disciplina)];
  const docente = dados.docentes[0];
  if (docente) {
    const nomes = formatarNomeProprio(docente).split(/\s+/);
    const curto = nomes.length > 1 ? [nomes[0], nomes[nomes.length - 1]] : nomes;
    blocos.push(blocoNome(curto.join(" ")));
  }
  return `${blocos.join(" - ")}.pdf`;
}

/**
 * Content-Disposition com o nome acentuado em UTF-8 (RFC 5987) e um fallback
 * ASCII sem acentos, para navegadores que só leem o `filename` simples.
 */
export function disposicaoPdf(nome: string, inline = false): string {
  const ascii = nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\u0020-\u007e]/g, "_")
    .replace(/"/g, "");
  return `${inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(nome)}`;
}

/**
 * Política: o FAC NÃO armazena PDFs gerados (preliminares ou validados) — só os
 * assinados enviados pelos usuários (`plano_assinado`). Todo pedido de PDF é
 * renderizado na hora, a partir do estado atual da oferta, e entregue sem
 * passar pelo Garage. A tarja de preliminar e o histórico do trâmite saem
 * do status e da trilha de auditoria vigentes.
 */
export async function gerarPdfAoVivo(
  ofertaId: string,
): Promise<{ pdf: Buffer; dados: DadosPlano; preliminar: boolean } | null> {
  const alvo = await coletarDadosPlano(ofertaId);
  if (!alvo) return null;
  const preliminar = ehPreliminar(alvo.status);
  const pdf = await renderizarPdf(alvo.dados, {
    preliminar,
    historico: await historicoPlano(ofertaId),
  });
  return { pdf, dados: alvo.dados, preliminar };
}
