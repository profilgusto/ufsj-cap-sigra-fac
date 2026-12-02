"use server";

import { DeleteObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { and, asc, desc, eq, gt, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, tables } from "@/db";
import type { AcaoLog, ReferenciaBibliografica } from "@/db/schema";
import { criarTokenEdicao, urlEdicao } from "@/lib/token";
import {
  enviarLinkEdicao,
  enviarPlanoDevolvido,
  enviarPlanoValidado,
} from "@/lib/mailer";
import { registrarEvento } from "@/lib/log";
import { exigirEdicaoCurso, temPapel } from "@/lib/auth";
import { cursoDaOferta, cursoPorId } from "@/lib/cursos";
import {
  coletarDadosPlano,
  garantirPdfOferta,
  gerarPdfOferta,
  historicoPlano,
  nomeArquivoPlano,
  renderizarPdf,
} from "@/lib/gerar-pdf";
import { rotuloOferta } from "@/lib/oferta";
import {
  sanitizarNomeArquivo,
  validarPdfAssinado,
} from "@/lib/plano-assinado";
import { s3, S3_BUCKET } from "@/lib/s3";
import { semestreDoCurso } from "@/lib/semestre";

/**
 * Estado do menu kebab: erro quando a reinicialização falha, `ok` quando
 * conclui (a tela usa isso para fechar o menu).
 */
export type ReinicioEstado = { error: string } | { ok: true } | null;

/**
 * Zera o preenchimento de uma oferta: apaga o conteúdo digitado pelo docente,
 * remove os PDFs gerados (arquivos no Garage (S3) + registros), revoga os links de
 * edição já enviados e volta o status para "aguardando link" — a coordenação
 * precisa gerar e enviar um link novo.
 */
export async function reinicializarPreenchimento(
  ofertaId: string,
  _prev: ReinicioEstado,
  _formData: FormData,
): Promise<ReinicioEstado> {
  const cursoId = await cursoDaOferta(ofertaId);
  const usuario = await exigirEdicaoCurso(cursoId);
  const rotulo = await rotuloOferta(ofertaId);

  await zerarOferta(ofertaId);

  await registrarEvento({
    acao: "oferta.preenchimento_reiniciado",
    entidade: "oferta",
    entidadeId: ofertaId,
    cursoId,
    ator: usuario.nome,
    descricao: `Preenchimento reinicializado da oferta ${rotulo}`,
  });
  revalidatePath("/planos-ensino");
  return { ok: true };
}

/**
 * Reinicializa o preenchimento de todas as ofertas do semestre do curso.
 * Sem confirmação aqui — a tela pede a confirmação antes de chamar.
 */
export async function reinicializarTodosPreenchimentos(
  cursoId: string,
  semestreId: string,
  _prev: ReinicioEstado,
  _formData: FormData,
): Promise<ReinicioEstado> {
  const usuario = await exigirEdicaoCurso(cursoId);
  const ativo = await semestreDoCurso(cursoId, semestreId);
  if (!ativo) return { ok: true };

  const ofertas = await db
    .select({ id: tables.oferta.id })
    .from(tables.oferta)
    .where(eq(tables.oferta.semestreId, ativo.id));
  for (const o of ofertas) await zerarOferta(o.id);

  await registrarEvento({
    acao: "oferta.preenchimento_reiniciado",
    entidade: "semestre",
    entidadeId: ativo.id,
    cursoId,
    ator: usuario.nome,
    descricao: `Preenchimento reinicializado de todas as ${ofertas.length} oferta(s) de ${ativo.ano}/${ativo.numero}`,
  });
  revalidatePath("/planos-ensino");
  return { ok: true };
}

/**
 * Parte comum das reinicializações (individual e em massa): apaga os PDFs
 * (arquivos no Garage (S3) + registros), revoga os links de edição e zera o
 * conteúdo/estado da oferta. Não confere permissão nem registra evento — quem
 * chama faz isso.
 */
async function zerarOferta(ofertaId: string) {
  const agora = new Date();
  const pdfs = await db
    .select({ minioKey: tables.planoPdf.minioKey })
    .from(tables.planoPdf)
    .where(eq(tables.planoPdf.ofertaId, ofertaId));
  for (const p of pdfs) {
    // Um objeto ausente no Garage (S3) não deve abortar a reinicialização.
    await s3
      .send(new DeleteObjectCommand({ Bucket: S3_BUCKET, Key: p.minioKey }))
      .catch(() => {});
  }
  await db.delete(tables.planoPdf).where(eq(tables.planoPdf.ofertaId, ofertaId));

  // O plano assinado arquivado também deixa de valer: o preenchimento volta ao
  // início e o documento se refere a um plano que não existe mais.
  const [assinado] = await db
    .select({ minioKey: tables.planoAssinado.minioKey })
    .from(tables.planoAssinado)
    .where(eq(tables.planoAssinado.ofertaId, ofertaId));
  if (assinado) {
    await s3
      .send(new DeleteObjectCommand({ Bucket: S3_BUCKET, Key: assinado.minioKey }))
      .catch(() => {});
    await db
      .delete(tables.planoAssinado)
      .where(eq(tables.planoAssinado.ofertaId, ofertaId));
  }

  // Os links já enviados deixam de valer: a oferta volta a "aguardando link" e
  // a coordenação gera/envia um link novo.
  await db
    .update(tables.tokenEdicao)
    .set({ revogadoEm: agora })
    .where(
      and(
        eq(tables.tokenEdicao.ofertaId, ofertaId),
        isNull(tables.tokenEdicao.revogadoEm),
      ),
    );

  await db
    .update(tables.oferta)
    .set({
      conteudoProgramatico: null,
      metodologiaEnsino: null,
      controleFreqAvaliacao: null,
      status: "aguardando_link",
      linkEnviadoEm: null,
      linkAbertoEm: null,
      rascunhoSalvoEm: null,
      submetidoEm: null,
      parecerRevisao: null,
      revisaoAtualizadaEm: null,
      coletadoEm: null,
      // Corta o histórico do plano: o trâmite anterior some do PDF e das telas.
      reinicializadoEm: agora,
      atualizadoEm: agora,
    })
    .where(eq(tables.oferta.id, ofertaId));
}

/** Uma oferta com os links já criados (um por docente), prontos para os emails. */
type LinkOferta = {
  disciplina: string;
  semestre: string;
  docentes: { nome: string; email: string; url: string }[];
};

/**
 * Primeira metade do envio: cria o token da oferta e registra o evento, sem
 * mandar email — quem chama agrupa as ofertas por docente antes de enviar.
 * Sem checagem de permissão nem revalidate. Retorna null quando não há o que
 * enviar (oferta inexistente ou sem docente).
 */
async function prepararLinkOferta(
  ofertaId: string,
  cursoId: string,
  ator: string,
): Promise<LinkOferta | null> {
  const [info] = await db
    .select({
      disciplina: tables.disciplina.componenteCurricular,
      ano: tables.semestre.ano,
      numero: tables.semestre.numero,
    })
    .from(tables.oferta)
    .innerJoin(tables.disciplina, eq(tables.oferta.disciplinaId, tables.disciplina.id))
    .innerJoin(tables.semestre, eq(tables.oferta.semestreId, tables.semestre.id))
    .where(eq(tables.oferta.id, ofertaId));
  if (!info) return null;

  const professores = await db
    .select({
      id: tables.professor.id,
      nome: tables.professor.nome,
      email: tables.professor.email,
    })
    .from(tables.ofertaProfessor)
    .innerJoin(
      tables.professor,
      eq(tables.ofertaProfessor.professorId, tables.professor.id),
    )
    .where(eq(tables.ofertaProfessor.ofertaId, ofertaId));
  if (professores.length === 0) return null;

  // Um token por docente: cada um recebe o seu link, o que permite identificar
  // quem abre/edita e revogar acessos individualmente.
  const docentes = await Promise.all(
    professores.map(async (p) => ({
      nome: p.nome,
      email: p.email,
      url: urlEdicao(await criarTokenEdicao(ofertaId, p.id)),
    })),
  );
  const semestre = `${info.ano}/${info.numero}`;

  // Carimba o último envio e avança o status apenas quando ainda aguardava o
  // link — reenviar não regride um plano que já esteja em etapa mais adiantada.
  const agora = new Date();
  await db
    .update(tables.oferta)
    .set({ linkEnviadoEm: agora, atualizadoEm: agora })
    .where(eq(tables.oferta.id, ofertaId));
  await db
    .update(tables.oferta)
    .set({ status: "link_enviado" })
    .where(
      and(
        eq(tables.oferta.id, ofertaId),
        eq(tables.oferta.status, "aguardando_link"),
      ),
    );

  await registrarEvento({
    acao: "oferta.link_enviado",
    entidade: "oferta",
    entidadeId: ofertaId,
    cursoId,
    ator,
    descricao: `Link de edição enviado para ${docentes.length} docente(s) — "${info.disciplina}" em ${semestre}`,
    dados: { destinatarios: docentes.map((d) => d.email) },
  });

  return { disciplina: info.disciplina, semestre, docentes };
}

/**
 * Segunda metade do envio: agrupa as ofertas por docente e manda UM email a
 * cada um, com todas as suas disciplinas — um docente com várias disciplinas
 * recebe um único email, não um por disciplina.
 */
async function enviarLinksAgrupados(ofertas: LinkOferta[], cursoId: string) {
  const curso = await cursoPorId(cursoId);
  const porDocente = new Map<
    string,
    {
      nome: string;
      email: string;
      semestre: string;
      disciplinas: { disciplina: string; url: string }[];
    }
  >();

  for (const o of ofertas) {
    for (const d of o.docentes) {
      const chave = d.email.trim().toLowerCase();
      let dest = porDocente.get(chave);
      if (!dest) {
        dest = { nome: d.nome, email: d.email, semestre: o.semestre, disciplinas: [] };
        porDocente.set(chave, dest);
      }
      dest.disciplinas.push({ disciplina: o.disciplina, url: d.url });
    }
  }

  for (const dest of porDocente.values()) {
    dest.disciplinas.sort((a, b) => a.disciplina.localeCompare(b.disciplina, "pt-BR"));
    await enviarLinkEdicao({
      para: dest.email,
      nomeProfessor: dest.nome,
      semestre: dest.semestre,
      disciplinas: dest.disciplinas,
      curso: curso
        ? { nome: curso.nome, emailCoordenacao: curso.emailCoordenacao }
        : undefined,
    });
  }
}

/** Resultado de um envio de link, consumido por `useActionState` na tela. */
export type EnvioEstado =
  | { ok: true; docentes: number }
  | { error: string }
  | null;

/** Gera um novo link e o envia por email a todos os docentes da oferta. */
export async function gerarEnviarLink(
  ofertaId: string,
  _prev: EnvioEstado,
  _formData: FormData,
): Promise<EnvioEstado> {
  const cursoId = await cursoDaOferta(ofertaId);
  const usuario = await exigirEdicaoCurso(cursoId);
  const preparada = await prepararLinkOferta(ofertaId, cursoId, usuario.nome);
  if (preparada) await enviarLinksAgrupados([preparada], cursoId);
  revalidatePath("/planos-ensino");
  return { ok: true, docentes: preparada?.docentes.length ?? 0 };
}

/**
 * Envia o link para todas as ofertas do semestre do curso que ainda
 * aguardam o envio (status "aguardando_link", com ≥1 docente e sem token ativo)
 * — o mesmo conjunto exibido como "Aguardando envio do link" na tabela.
 */
export async function enviarLinkParaTodos(
  cursoId: string,
  semestreId: string,
  _prev: EnvioEstado,
  _formData: FormData,
): Promise<EnvioEstado> {
  const usuario = await exigirEdicaoCurso(cursoId);
  const ativo = await semestreDoCurso(cursoId, semestreId);
  if (!ativo) return { ok: true, docentes: 0 };

  const candidatas = await db
    .select({ id: tables.oferta.id })
    .from(tables.oferta)
    .where(
      and(
        eq(tables.oferta.semestreId, ativo.id),
        eq(tables.oferta.status, "aguardando_link"),
      ),
    );
  const ids = candidatas.map((o) => o.id);
  if (ids.length === 0) return { ok: true, docentes: 0 };

  const comDocente = new Set(
    (
      await db
        .select({ ofertaId: tables.ofertaProfessor.ofertaId })
        .from(tables.ofertaProfessor)
        .where(inArray(tables.ofertaProfessor.ofertaId, ids))
    ).map((r) => r.ofertaId),
  );

  const agora = new Date();
  const comTokenAtivo = new Set(
    (
      await db
        .select({
          ofertaId: tables.tokenEdicao.ofertaId,
          expiraEm: tables.tokenEdicao.expiraEm,
        })
        .from(tables.tokenEdicao)
        .where(
          and(
            inArray(tables.tokenEdicao.ofertaId, ids),
            isNull(tables.tokenEdicao.revogadoEm),
          ),
        )
    )
      .filter((t) => t.expiraEm > agora)
      .map((t) => t.ofertaId),
  );

  const alvo = ids.filter((id) => comDocente.has(id) && !comTokenAtivo.has(id));
  return enviarLinkDeOfertas(alvo, cursoId, usuario.nome);
}

/**
 * Envia o link às ofertas escolhidas na coluna "Seleção" da tela. Diferente do
 * envio aos faltantes, aqui a escolha é explícita: reenvia mesmo a quem já
 * recebeu (é o mesmo efeito do "reenviar link" de cada linha, em lote). Só
 * aceita ofertas do semestre do curso — o id vem do cliente.
 */
export async function enviarLinkParaSelecionados(
  cursoId: string,
  semestreId: string,
  ofertaIds: string[],
  _prev: EnvioEstado,
  _formData: FormData,
): Promise<EnvioEstado> {
  const usuario = await exigirEdicaoCurso(cursoId);
  if (ofertaIds.length === 0) return { ok: true, docentes: 0 };
  const ativo = await semestreDoCurso(cursoId, semestreId);
  if (!ativo) return { ok: true, docentes: 0 };

  const doSemestre = await db
    .select({ id: tables.oferta.id })
    .from(tables.oferta)
    .where(
      and(
        eq(tables.oferta.semestreId, ativo.id),
        inArray(tables.oferta.id, ofertaIds),
      ),
    );
  return enviarLinkDeOfertas(
    doSemestre.map((o) => o.id),
    cursoId,
    usuario.nome,
  );
}

/**
 * Trecho comum dos envios em lote: gera os links das ofertas dadas, manda um
 * email por docente e devolve quantos docentes distintos foram notificados.
 * Não confere permissão — quem chama já fez isso.
 */
async function enviarLinkDeOfertas(
  ofertaIds: string[],
  cursoId: string,
  ator: string,
): Promise<EnvioEstado> {
  const preparadas: LinkOferta[] = [];
  for (const ofertaId of ofertaIds) {
    const preparada = await prepararLinkOferta(ofertaId, cursoId, ator);
    if (preparada) preparadas.push(preparada);
  }
  await enviarLinksAgrupados(preparadas, cursoId);
  revalidatePath("/planos-ensino");
  const emails = new Set(
    preparadas.flatMap((p) => p.docentes.map((d) => d.email.trim().toLowerCase())),
  );
  return { ok: true, docentes: emails.size };
}

/**
 * Reaproveita o token de edição ativo (não revogado, não expirado) do docente
 * para a oferta, ou cria um novo se não houver — usado ao reabrir o plano numa
 * devolução, sem obrigar o docente a um link diferente do que já recebeu.
 */
async function tokenAtivoOuNovo(
  ofertaId: string,
  professorId: string,
): Promise<string> {
  const [ativo] = await db
    .select({ token: tables.tokenEdicao.token })
    .from(tables.tokenEdicao)
    .where(
      and(
        eq(tables.tokenEdicao.ofertaId, ofertaId),
        eq(tables.tokenEdicao.professorId, professorId),
        isNull(tables.tokenEdicao.revogadoEm),
        gt(tables.tokenEdicao.expiraEm, new Date()),
      ),
    )
    .orderBy(desc(tables.tokenEdicao.criadoEm))
    .limit(1);
  return ativo?.token ?? (await criarTokenEdicao(ofertaId, professorId));
}

/** Docentes de uma oferta, para os emails do trâmite do plano. */
async function docentesDaOferta(ofertaId: string) {
  return db
    .select({
      id: tables.professor.id,
      nome: tables.professor.nome,
      email: tables.professor.email,
    })
    .from(tables.ofertaProfessor)
    .innerJoin(
      tables.professor,
      eq(tables.ofertaProfessor.professorId, tables.professor.id),
    )
    .where(eq(tables.ofertaProfessor.ofertaId, ofertaId));
}

/** Resultado das ações de revisão, consumido por `useActionState` no modal. */
export type RevisaoEstado = { ok: true } | { error: string } | null;

/**
 * Devolve o plano ao docente para ajustes: grava o parecer, muda o status para
 * "em_revisao" (reabrindo a edição) e envia um email a cada docente com o
 * parecer e o link reaberto. Ao reenviar, o plano volta a "aguardando_revisao".
 */
export async function devolverParaRevisao(
  ofertaId: string,
  _prev: RevisaoEstado,
  formData: FormData,
): Promise<RevisaoEstado> {
  const cursoId = await cursoDaOferta(ofertaId);
  const usuario = await exigirEdicaoCurso(cursoId);
  const parecer = String(formData.get("parecer") ?? "").trim();
  if (!parecer)
    return { error: "Escreva um parecer antes de devolver o plano." };

  const [info] = await db
    .select({
      disciplina: tables.disciplina.componenteCurricular,
      ano: tables.semestre.ano,
      numero: tables.semestre.numero,
    })
    .from(tables.oferta)
    .innerJoin(tables.disciplina, eq(tables.oferta.disciplinaId, tables.disciplina.id))
    .innerJoin(tables.semestre, eq(tables.oferta.semestreId, tables.semestre.id))
    .where(eq(tables.oferta.id, ofertaId));
  if (!info) return { error: "Oferta não encontrada." };

  const agora = new Date();
  await db
    .update(tables.oferta)
    .set({
      status: "em_revisao",
      parecerRevisao: parecer,
      revisaoAtualizadaEm: agora,
      atualizadoEm: agora,
    })
    .where(eq(tables.oferta.id, ofertaId));

  const professores = await docentesDaOferta(ofertaId);

  const curso = await cursoPorId(cursoId);
  const semestre = `${info.ano}/${info.numero}`;
  for (const p of professores) {
    const url = urlEdicao(await tokenAtivoOuNovo(ofertaId, p.id));
    await enviarPlanoDevolvido({
      para: p.email,
      nomeProfessor: p.nome,
      disciplina: info.disciplina,
      semestre,
      parecer,
      url,
      curso: curso
        ? { nome: curso.nome, emailCoordenacao: curso.emailCoordenacao }
        : undefined,
    });
  }

  await registrarEvento({
    acao: "plano.devolvido",
    entidade: "oferta",
    entidadeId: ofertaId,
    cursoId,
    ator: usuario.nome,
    descricao: `Plano devolvido para revisão — ${await rotuloOferta(ofertaId)}`,
    // O parecer vai para o log porque `oferta.parecer_revisao` guarda só o
    // último: sem isto, as devoluções anteriores somem do histórico do plano.
    dados: { destinatarios: professores.map((p) => p.email), parecer },
  });
  revalidatePath("/planos-ensino");
  return { ok: true };
}

/**
 * Marca o plano como válido: status "finalizado" e geração do PDF oficial (sem
 * o banner "preliminar"). A ordem importa — o status é atualizado antes de
 * gerar o PDF, para que o snapshot saia como versão definitiva, e o evento
 * "plano.finalizado" é registrado ANTES da geração, para que a validação já
 * apareça no histórico congelado no snapshot (e no anexo do email ao docente).
 */
export async function finalizarPlano(
  ofertaId: string,
  _prev: RevisaoEstado,
  _formData: FormData,
): Promise<RevisaoEstado> {
  const cursoId = await cursoDaOferta(ofertaId);
  const usuario = await exigirEdicaoCurso(cursoId);

  const agora = new Date();
  await db
    .update(tables.oferta)
    .set({
      status: "finalizado",
      revisaoAtualizadaEm: agora,
      atualizadoEm: agora,
    })
    .where(eq(tables.oferta.id, ofertaId));

  await registrarEvento({
    acao: "plano.finalizado",
    entidade: "oferta",
    entidadeId: ofertaId,
    cursoId,
    ator: usuario.nome,
    descricao: `Plano finalizado — ${await rotuloOferta(ofertaId)}`,
  });

  await gerarPdfOferta(ofertaId);
  await avisarDocentesPlanoValidado(ofertaId, cursoId);

  revalidatePath("/planos-ensino");
  return { ok: true };
}

/**
 * Avisa cada docente da oferta de que o plano foi validado, anexando o PDF
 * PRELIMINAR — é a versão que traz a tarja com o histórico completo do trâmite
 * (submissões, devoluções e a validação). O PDF é renderizado aqui, e não
 * reaproveitado do arquivado, porque o snapshot guardado é o oficial (sem
 * tarja), que segue para a coleta de assinaturas.
 *
 * Uma falha no email (SMTP fora do ar, PDF que não renderiza) não desfaz a
 * validação, que já está gravada: fica só no log do servidor.
 */
async function avisarDocentesPlanoValidado(ofertaId: string, cursoId: string) {
  try {
    const alvo = await coletarDadosPlano(ofertaId);
    if (!alvo) return;
    const docentes = await docentesDaOferta(ofertaId);
    if (docentes.length === 0) return;

    const pdf = await renderizarPdf(alvo.dados, {
      preliminar: true,
      historico: await historicoPlano(ofertaId),
    });
    const nomeArquivo = nomeArquivoPlano(alvo.dados);
    const curso = await cursoPorId(cursoId);
    const semestre = `${alvo.dados.ano}/${alvo.dados.semestre}`;

    for (const d of docentes) {
      await enviarPlanoValidado({
        para: d.email,
        nomeProfessor: d.nome,
        disciplina: alvo.dados.disciplina,
        semestre,
        pdf,
        nomeArquivo,
        curso: curso
          ? { nome: curso.nome, emailCoordenacao: curso.emailCoordenacao }
          : undefined,
      });
    }
  } catch (erro) {
    console.error("[planos-ensino] falha ao avisar docentes da validação:", erro);
  }
}

/** Resultado da coleta para assinatura, consumido por `useActionState`. */
export type ColetaEstado = { ok: true } | { error: string } | null;

/**
 * Marca o plano como coletado para assinatura: a coordenação baixou o PDF
 * oficial para colher as assinaturas fora do sistema. Só vale a partir de
 * "finalizado" — coletar de novo (já coletado) não faz nada e não reescreve o
 * carimbo. O download em si é disparado pela tela, depois desta confirmação.
 */
export async function coletarParaAssinatura(
  ofertaId: string,
  _prev: ColetaEstado,
  _formData: FormData,
): Promise<ColetaEstado> {
  const cursoId = await cursoDaOferta(ofertaId);
  const usuario = await exigirEdicaoCurso(cursoId);

  const [o] = await db
    .select({ status: tables.oferta.status })
    .from(tables.oferta)
    .where(eq(tables.oferta.id, ofertaId));
  if (!o) return { error: "Oferta não encontrada." };
  if (o.status === "coletado_assinatura") return { ok: true };
  if (o.status !== "finalizado")
    return { error: "O plano precisa estar finalizado para ser coletado." };

  const agora = new Date();
  await db
    .update(tables.oferta)
    .set({ status: "coletado_assinatura", coletadoEm: agora, atualizadoEm: agora })
    .where(
      and(
        eq(tables.oferta.id, ofertaId),
        eq(tables.oferta.status, "finalizado"),
      ),
    );

  await registrarEvento({
    acao: "plano.coletado_assinatura",
    entidade: "oferta",
    entidadeId: ofertaId,
    cursoId,
    ator: usuario.nome,
    descricao: `Plano coletado para assinatura — ${await rotuloOferta(ofertaId)}`,
  });
  revalidatePath("/planos-ensino");
  return { ok: true };
}

/**
 * Resultado da coleta em lote: os ids efetivamente coletados, que a tela usa
 * para pedir o ZIP só com esses PDFs.
 */
export type ColetaLoteEstado =
  | { ok: true; ofertaIds: string[] }
  | { error: string }
  | null;

/**
 * Coleta para assinatura, de uma vez, os planos JÁ VALIDADOS do semestre
 * — todos eles (`ofertaIds` nulo) ou apenas os escolhidos na coluna "Seleção".
 * Vale a mesma regra da coleta individual: só entra quem está em "finalizado",
 * então planos já coletados ou ainda em trâmite são simplesmente ignorados (o
 * id vem do cliente e nunca dispensa a conferência aqui).
 *
 * Depois de carimbar, garante o PDF vigente de cada oferta: o novo marco entra
 * no histórico do documento, e é esse arquivo que o ZIP entrega.
 */
export async function coletarLoteParaAssinatura(
  cursoId: string,
  semestreId: string,
  /** `null` = todos os validados do semestre. */
  ofertaIds: string[] | null,
  _prev: ColetaLoteEstado,
  _formData: FormData,
): Promise<ColetaLoteEstado> {
  const usuario = await exigirEdicaoCurso(cursoId);
  if (ofertaIds !== null && ofertaIds.length === 0)
    return { ok: true, ofertaIds: [] };
  const ativo = await semestreDoCurso(cursoId, semestreId);
  if (!ativo) return { ok: true, ofertaIds: [] };

  const validadas = await db
    .select({ id: tables.oferta.id })
    .from(tables.oferta)
    .where(
      and(
        eq(tables.oferta.semestreId, ativo.id),
        eq(tables.oferta.status, "finalizado"),
        ...(ofertaIds ? [inArray(tables.oferta.id, ofertaIds)] : []),
      ),
    );
  if (validadas.length === 0) return { ok: true, ofertaIds: [] };

  const agora = new Date();
  const coletadas: string[] = [];
  for (const { id } of validadas) {
    // A condição de status na cláusula garante que uma coleta concorrente não
    // seja sobrescrita — quem não mudar nada fica de fora do ZIP.
    const feitas = await db
      .update(tables.oferta)
      .set({
        status: "coletado_assinatura",
        coletadoEm: agora,
        atualizadoEm: agora,
      })
      .where(
        and(eq(tables.oferta.id, id), eq(tables.oferta.status, "finalizado")),
      )
      .returning({ id: tables.oferta.id });
    if (feitas.length === 0) continue;
    coletadas.push(id);
    await registrarEvento({
      acao: "plano.coletado_assinatura",
      entidade: "oferta",
      entidadeId: id,
      cursoId,
      ator: usuario.nome,
      descricao: `Plano coletado para assinatura — ${await rotuloOferta(id)}`,
    });
  }

  // Sem isso o ZIP poderia servir um PDF anterior à validação/coleta (ou nem
  // existir, se ninguém tivesse baixado o plano ainda).
  for (const id of coletadas) await garantirPdfOferta(id);

  revalidatePath("/planos-ensino");
  return { ok: true, ofertaIds: coletadas };
}

/** Resultado do envio do plano assinado, consumido por `useActionState`. */
export type AssinadoEstado =
  | { ok: true; substituido: boolean }
  | { error: string }
  | null;

/**
 * Arquiva o PDF do plano JÁ ASSINADO (docente + coordenação), enviado pela
 * coordenação depois da coleta. Só aceita PDF de até 1 MB, conferido pelos
 * magic bytes. Uma oferta guarda um único arquivo: reenviar SUBSTITUI o
 * anterior — ação restrita à coordenação do curso e registrada no log com
 * ação própria (`plano.assinado_substituido`), para que a troca do documento
 * arquivado nunca passe despercebida.
 */
export async function enviarPlanoAssinado(
  ofertaId: string,
  _prev: AssinadoEstado,
  formData: FormData,
): Promise<AssinadoEstado> {
  const cursoId = await cursoDaOferta(ofertaId);
  const usuario = await exigirEdicaoCurso(cursoId);

  const [o] = await db
    .select({ status: tables.oferta.status })
    .from(tables.oferta)
    .where(eq(tables.oferta.id, ofertaId));
  if (!o) return { error: "Oferta não encontrada." };
  if (o.status !== "coletado_assinatura")
    return {
      error:
        "O plano precisa estar coletado para assinatura antes do envio do PDF assinado.",
    };

  const [atual] = await db
    .select({
      id: tables.planoAssinado.id,
      minioKey: tables.planoAssinado.minioKey,
    })
    .from(tables.planoAssinado)
    .where(eq(tables.planoAssinado.ofertaId, ofertaId));

  // Substituir apaga o documento arquivado: exige o papel de coordenação (a
  // edição do curso, por si, já é dela hoje — a checagem explícita mantém a
  // restrição caso outro papel ganhe permissão de edição no futuro).
  if (atual && !temPapel(usuario.papel, "coordenacao"))
    return {
      error:
        "Substituir o plano assinado é uma ação restrita à coordenação do curso.",
    };

  const validado = await validarPdfAssinado(formData.get("arquivo"));
  if (!validado.ok) return { error: validado.erro };

  const key = `planos-assinados/${ofertaId}/${Date.now()}-${sanitizarNomeArquivo(validado.nome)}`;
  await s3.send(
    new PutObjectCommand({
      Bucket: S3_BUCKET,
      Key: key,
      Body: validado.bytes,
      ContentType: "application/pdf",
    }),
  );

  const agora = new Date();
  const valores = {
    nomeOriginal: validado.nome,
    tamanhoBytes: validado.bytes.length,
    minioKey: key,
    enviadoPor: usuario.nome,
    enviadoEm: agora,
  };
  if (atual) {
    await db
      .update(tables.planoAssinado)
      .set(valores)
      .where(eq(tables.planoAssinado.id, atual.id));
    // O arquivo antigo sai do Garage (S3) só depois de o registro já apontar para o
    // novo; um objeto ausente lá não deve derrubar a substituição.
    await s3
      .send(new DeleteObjectCommand({ Bucket: S3_BUCKET, Key: atual.minioKey }))
      .catch(() => {});
  } else {
    await db.insert(tables.planoAssinado).values({ ofertaId, ...valores });
  }

  const rotulo = await rotuloOferta(ofertaId);
  await registrarEvento({
    acao: atual ? "plano.assinado_substituido" : "plano.assinado_arquivado",
    entidade: "oferta",
    entidadeId: ofertaId,
    cursoId,
    ator: usuario.nome,
    descricao: atual
      ? `Plano assinado SUBSTITUÍDO — ${rotulo} (novo arquivo: ${validado.nome})`
      : `Plano assinado arquivado — ${rotulo} (${validado.nome})`,
    dados: {
      nomeArquivo: validado.nome,
      tamanhoBytes: validado.bytes.length,
      minioKey: key,
      ...(atual ? { minioKeyAnterior: atual.minioKey } : {}),
    },
  });
  revalidatePath("/planos-ensino");
  return { ok: true, substituido: atual !== undefined };
}

/** Conteúdo de uma submissão, como o docente a enviou. */
export type SubmissaoHistorico = {
  conteudoProgramatico: string;
  metodologiaEnsino: string;
  controleFreqAvaliacao: string;
};

/** Uma etapa já percorrida pelo plano, na tabela do histórico do processo. */
export type EventoHistorico = {
  id: string;
  etapa: string;
  /** ISO — a tela formata em Brasília. */
  quando: string;
  ator: string | null;
  /** Preenchido nas submissões: o conteúdo enviado naquela vez. */
  submissao: SubmissaoHistorico | null;
  /** Preenchido nas devoluções: a mensagem que o docente recebeu. */
  parecer: string | null;
};

/**
 * Rótulo de cada ação do log na tabela do histórico. As ações fora deste mapa
 * (geração de PDF, atribuição de docente etc.) não são etapas do processo e
 * ficam de fora — quem quiser a trilha completa tem a tela de atividade.
 * "plano.enviado" é resolvido à parte: vira "Revisão submetida" quando já houve
 * uma devolução antes, como na coluna Status da tabela.
 */
const ETAPA_POR_ACAO: Partial<Record<AcaoLog, string>> = {
  "oferta.link_enviado": "Link enviado",
  "plano.rascunho_salvo": "Rascunho salvo",
  "plano.devolvido": "Revisão solicitada",
  "plano.finalizado": "Plano validado",
  "plano.coletado_assinatura": "Coletado para assinatura",
  "plano.assinado_arquivado": "Plano assinado",
  "plano.assinado_substituido": "Plano assinado (substituído)",
};

/** Campo de texto do `dados` do log, quando presente. */
function textoDeDados(
  dados: Record<string, unknown> | null,
  chave: string,
): string | null {
  const v = dados?.[chave];
  return typeof v === "string" ? v : null;
}

/**
 * Histórico completo do trâmite de um plano, do primeiro estado ao atual, para
 * o painel "Histórico" do modal de revisão. A fonte é a trilha de auditoria
 * (`log_atividade`), cortada em `reinicializadoEm`: reinicializar o
 * preenchimento zera o processo, e o trâmite anterior não conta mais.
 *
 * "Link aberto" não tem linha no log — é só um carimbo na oferta —, então entra
 * sintetizado a partir dele, na ordem cronológica das demais etapas.
 *
 * Submissões e devoluções anteriores à gravação desses conteúdos no log ficam
 * sem detalhe; as ÚLTIMAS de cada tipo caem no que a oferta ainda guarda
 * (conteúdo corrente e `parecerRevisao`), de forma que o histórico de um plano
 * já em andamento não apareça vazio.
 */
export async function carregarHistoricoPlano(
  ofertaId: string,
): Promise<EventoHistorico[]> {
  const cursoId = await cursoDaOferta(ofertaId);
  await exigirEdicaoCurso(cursoId);

  const [o] = await db
    .select({
      conteudoProgramatico: tables.oferta.conteudoProgramatico,
      metodologiaEnsino: tables.oferta.metodologiaEnsino,
      controleFreqAvaliacao: tables.oferta.controleFreqAvaliacao,
      parecerRevisao: tables.oferta.parecerRevisao,
      linkAbertoEm: tables.oferta.linkAbertoEm,
      rascunhoSalvoEm: tables.oferta.rascunhoSalvoEm,
      reinicializadoEm: tables.oferta.reinicializadoEm,
    })
    .from(tables.oferta)
    .where(eq(tables.oferta.id, ofertaId));
  if (!o) return [];

  const corte = o.reinicializadoEm;
  const linhas = await db
    .select({
      id: tables.logAtividade.id,
      criadoEm: tables.logAtividade.criadoEm,
      acao: tables.logAtividade.acao,
      ator: tables.logAtividade.ator,
      dados: tables.logAtividade.dados,
    })
    .from(tables.logAtividade)
    .where(
      and(
        eq(tables.logAtividade.entidadeId, ofertaId),
        corte ? gt(tables.logAtividade.criadoEm, corte) : undefined,
      ),
    )
    .orderBy(asc(tables.logAtividade.criadoEm));

  const eventos: EventoHistorico[] = [];
  let houveDevolucao = false;
  for (const l of linhas) {
    const etapa =
      l.acao === "plano.enviado"
        ? houveDevolucao
          ? "Revisão submetida"
          : "Plano submetido"
        : ETAPA_POR_ACAO[l.acao];
    if (!etapa) continue;

    const conteudoProgramatico = textoDeDados(l.dados, "conteudoProgramatico");
    const metodologiaEnsino = textoDeDados(l.dados, "metodologiaEnsino");
    const controleFreqAvaliacao = textoDeDados(l.dados, "controleFreqAvaliacao");
    const temSubmissao =
      l.acao === "plano.enviado" &&
      (conteudoProgramatico !== null ||
        metodologiaEnsino !== null ||
        controleFreqAvaliacao !== null);

    eventos.push({
      id: l.id,
      etapa,
      quando: l.criadoEm.toISOString(),
      ator: l.ator,
      submissao: temSubmissao
        ? {
            conteudoProgramatico: conteudoProgramatico ?? "",
            metodologiaEnsino: metodologiaEnsino ?? "",
            controleFreqAvaliacao: controleFreqAvaliacao ?? "",
          }
        : null,
      parecer:
        l.acao === "plano.devolvido" ? textoDeDados(l.dados, "parecer") : null,
    });
    if (l.acao === "plano.devolvido") houveDevolucao = true;
  }

  // Última devolução sem parecer no log: a oferta guarda o parecer vigente.
  const ultimaDevolucao = eventos.findLast((e) => e.etapa === "Revisão solicitada");
  if (ultimaDevolucao && !ultimaDevolucao.parecer && o.parecerRevisao)
    ultimaDevolucao.parecer = o.parecerRevisao;

  // Última submissão sem conteúdo no log: o conteúdo corrente da oferta ainda é
  // o submetido, desde que o docente não tenha salvado rascunho depois.
  const ultimaSubmissao = eventos.findLast(
    (e) => e.etapa === "Plano submetido" || e.etapa === "Revisão submetida",
  );
  if (
    ultimaSubmissao &&
    !ultimaSubmissao.submissao &&
    (!o.rascunhoSalvoEm ||
      o.rascunhoSalvoEm.getTime() <= new Date(ultimaSubmissao.quando).getTime())
  )
    ultimaSubmissao.submissao = {
      conteudoProgramatico: o.conteudoProgramatico ?? "",
      metodologiaEnsino: o.metodologiaEnsino ?? "",
      controleFreqAvaliacao: o.controleFreqAvaliacao ?? "",
    };

  if (o.linkAbertoEm && (!corte || o.linkAbertoEm > corte))
    eventos.push({
      id: "link-aberto",
      etapa: "Link aberto",
      quando: o.linkAbertoEm.toISOString(),
      ator: null,
      submissao: null,
      parecer: null,
    });
  eventos.sort((a, b) => a.quando.localeCompare(b.quando));
  return eventos;
}

/** Ementa oficial (PPC) da disciplina, para consulta durante a revisão. */
export type EmentaRevisao = {
  componenteCurricular: string;
  curriculo: string;
  periodo: string;
  chTotal: number;
  chTeorica: number | null;
  chPratica: number | null;
  preRequisito: string;
  correquisito: string;
  ementa: string;
  objetivos: string;
  bibliografiaBasica: ReferenciaBibliografica[];
  bibliografiaComplementar: ReferenciaBibliografica[];
};

/** Conteúdo submetido + parecer de uma oferta, para o modal de revisão. */
export type PlanoRevisao = {
  conteudoProgramatico: string;
  metodologiaEnsino: string;
  controleFreqAvaliacao: string;
  parecerRevisao: string | null;
  ementa: EmentaRevisao;
};

/** Carrega, sob demanda, o conteúdo do plano exibido no modal de revisão. */
export async function carregarPlanoRevisao(
  ofertaId: string,
): Promise<PlanoRevisao | null> {
  const cursoId = await cursoDaOferta(ofertaId);
  await exigirEdicaoCurso(cursoId);

  const [o] = await db
    .select({
      conteudoProgramatico: tables.oferta.conteudoProgramatico,
      metodologiaEnsino: tables.oferta.metodologiaEnsino,
      controleFreqAvaliacao: tables.oferta.controleFreqAvaliacao,
      parecerRevisao: tables.oferta.parecerRevisao,
      disciplina: tables.disciplina,
    })
    .from(tables.oferta)
    .innerJoin(
      tables.disciplina,
      eq(tables.oferta.disciplinaId, tables.disciplina.id),
    )
    .where(eq(tables.oferta.id, ofertaId));
  if (!o) return null;
  const d = o.disciplina;
  return {
    conteudoProgramatico: o.conteudoProgramatico ?? "",
    metodologiaEnsino: o.metodologiaEnsino ?? "",
    controleFreqAvaliacao: o.controleFreqAvaliacao ?? "",
    parecerRevisao: o.parecerRevisao,
    ementa: {
      componenteCurricular: d.componenteCurricular,
      curriculo: d.curriculo,
      periodo: d.periodo,
      chTotal: d.chTotal,
      chTeorica: d.chTeorica,
      chPratica: d.chPratica,
      preRequisito: d.preRequisito,
      correquisito: d.correquisito,
      ementa: d.ementa,
      objetivos: d.objetivos,
      bibliografiaBasica: d.bibliografiaBasica,
      bibliografiaComplementar: d.bibliografiaComplementar,
    },
  };
}
