import { PutObjectCommand } from "@aws-sdk/client-s3";
import { and, asc, desc, eq, gt, inArray, isNull } from "drizzle-orm";
import { db, tables } from "@/db";
import type { StatusOferta } from "@/db/schema";
import { cursoUsaCompetencias } from "@/lib/competencias";
import { s3, S3_BUCKET } from "@/lib/s3";
import { formatarNomeProprio } from "@/lib/nome";
import {
  montarHtmlPlano,
  type DadosPlano,
  type EventoPlano,
} from "@/lib/plano-html";
import { planoFinalizado } from "@/lib/plano-status";
import { sufixoTurmaOferta } from "@/lib/oferta";

const PDF_WORKER_URL = process.env.PDF_WORKER_URL ?? "http://localhost:4000";

/**
 * Enquanto o plano não é finalizado pelo revisor, todo PDF sai como preliminar
 * (com a tarja "PLANO DE ENSINO PRELIMINAR"). Só os status já validados pelo
 * revisor ("finalizado" e "coletado_assinatura") produzem a versão oficial,
 * sem a tarja.
 */
function ehPreliminar(status: StatusOferta): boolean {
  return !planoFinalizado(status);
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
    ...(cursoUsaCompetencias(c.sigla)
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

function slug(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // remove acentos
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .toLowerCase();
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
 * Renderiza os `dados`, sobe ao Garage (S3) e grava o snapshot congelado. O snapshot
 * inclui o flag `preliminar` e o histórico para que a virada de
 * preliminar→oficial (ao finalizar) e cada novo marco do trâmite sejam
 * detectados como mudança e forcem uma nova geração. Não mexe no status da
 * oferta — quem chama já cuidou disso (a máquina de revisão).
 */
async function persistirPdf(
  ofertaId: string,
  dados: DadosPlano,
  preliminar: boolean,
  historico: EventoPlano[],
): Promise<{ id: string; minioKey: string }> {
  const pdf = await renderizarPdf(dados, { preliminar, historico });

  const key = `planos/${dados.ano}-${dados.semestre}/${slug(dados.disciplina)}-${Date.now()}.pdf`;
  await s3.send(
    new PutObjectCommand({
      Bucket: S3_BUCKET,
      Key: key,
      Body: pdf,
      ContentType: "application/pdf",
    }),
  );

  const [registro] = await db
    .insert(tables.planoPdf)
    .values({
      ofertaId,
      snapshot: { ...dados, preliminar, historico },
      minioKey: key,
    })
    .returning({ id: tables.planoPdf.id });

  return { id: registro.id, minioKey: key };
}

/**
 * Gera o PDF de uma oferta (preliminar ou oficial, conforme o status atual):
 * renderiza, sobe ao Garage (S3) e grava o snapshot congelado.
 */
export async function gerarPdfOferta(ofertaId: string): Promise<string | null> {
  const alvo = await coletarDadosPlano(ofertaId);
  if (!alvo) return null;
  const { id } = await persistirPdf(
    ofertaId,
    alvo.dados,
    ehPreliminar(alvo.status),
    await historicoPlano(ofertaId),
  );
  return id;
}

/** Reordena chaves recursivamente para comparar objetos independe da ordem. */
function canonico(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonico);
  if (v && typeof v === "object") {
    return Object.fromEntries(
      Object.keys(v as Record<string, unknown>)
        .sort()
        .map((k) => [k, canonico((v as Record<string, unknown>)[k])]),
    );
  }
  return v;
}

/**
 * Retorna o PDF vigente da oferta, gerando um novo quando ainda não existe ou
 * quando o conteúdo atual difere do snapshot congelado no último PDF. `gerado`
 * indica se um arquivo novo foi produzido nesta chamada.
 *
 * `permitirGerar: false` entrega apenas o que já está arquivado: gerar grava
 * no Garage (S3), insere em `plano_pdf` e registra na auditoria, então é um efeito
 * colateral que não cabe a quem só tem permissão de leitura do curso. Nesse
 * modo, um PDF defasado é servido como está (e os `dados` vêm do snapshot
 * dele, para que o nome do arquivo bata com o conteúdo entregue).
 */
export async function garantirPdfOferta(
  ofertaId: string,
  { permitirGerar = true }: { permitirGerar?: boolean } = {},
): Promise<
  { id: string; minioKey: string; gerado: boolean; dados: DadosPlano } | null
> {
  const alvo = await coletarDadosPlano(ofertaId);
  if (!alvo) return null;
  const preliminar = ehPreliminar(alvo.status);
  const historico = await historicoPlano(ofertaId);
  // O flag `preliminar` e o histórico entram na comparação para que finalizar
  // (preliminar → oficial) e cada novo marco do trâmite contem como mudança e
  // regenerem o PDF, mesmo com o conteúdo do plano igual.
  const snapshotAlvo = { ...alvo.dados, preliminar, historico };

  const [atual] = await db
    .select({
      id: tables.planoPdf.id,
      minioKey: tables.planoPdf.minioKey,
      snapshot: tables.planoPdf.snapshot,
    })
    .from(tables.planoPdf)
    // Só conta PDF cujo arquivo ainda existe: passada a retenção de 1 ano o
    // arquivo sai do Garage (o registro/snapshot ficam), e aí um novo é gerado.
    // A expiração é por idade, então se o mais recente expirou os anteriores
    // também expiraram.
    .where(
      and(
        eq(tables.planoPdf.ofertaId, ofertaId),
        isNull(tables.planoPdf.arquivoRemovidoEm),
      ),
    )
    .orderBy(desc(tables.planoPdf.geradoEm))
    .limit(1);

  if (
    atual &&
    JSON.stringify(canonico(atual.snapshot)) ===
      JSON.stringify(canonico(snapshotAlvo))
  ) {
    return {
      id: atual.id,
      minioKey: atual.minioKey,
      gerado: false,
      dados: alvo.dados,
    };
  }

  if (!permitirGerar) {
    if (!atual) return null;
    return {
      id: atual.id,
      minioKey: atual.minioKey,
      gerado: false,
      dados: atual.snapshot as DadosPlano,
    };
  }

  const novo = await persistirPdf(ofertaId, alvo.dados, preliminar, historico);
  return { ...novo, gerado: true, dados: alvo.dados };
}
