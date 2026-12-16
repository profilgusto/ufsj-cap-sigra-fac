"use server";

import { DeleteObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { and, asc, desc, eq, gt, inArray, isNull, or } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, tables } from "@/db";
import type {
  AcaoLog,
  ReferenciaBibliografica,
  StatusOferta,
} from "@/db/schema";
import {
  assinarTokenEdicao,
  criarTokenEdicao,
  urlEdicao,
  urlRevisaoPlanos,
} from "@/lib/token";
import {
  enviarLinkEdicao,
  enviarLembretePreenchimento,
  enviarPlanoDevolvido,
  enviarRevisaoAtribuida,
} from "@/lib/mailer";
import { registrarEvento } from "@/lib/log";
import { exigirEdicaoCurso, exigirRevisaoCurso, temPapel } from "@/lib/auth";
import { cursoUsaCompetencias } from "@/lib/competencias";
import { cursoDaOferta, cursoPorId } from "@/lib/cursos";
import {
  rotuloOferta,
  sufixoTurmaOferta,
  sufixosDoSemestre,
} from "@/lib/oferta";
import {
  sanitizarNomeArquivo,
  validarPdfAssinado,
} from "@/lib/plano-assinado";
import { s3, S3_BUCKET } from "@/lib/s3";
import { ehUuid } from "@/lib/uuid";
import { semestreDoCurso, semestreParam } from "@/lib/semestre";

/**
 * Estado do menu kebab: erro quando a reinicialização falha, `ok` quando
 * conclui (a tela usa isso para fechar o menu).
 */
export type ReinicioEstado = { error: string } | { ok: true } | null;

/** Reinicializar é destrutivo e irreversível: só o papel admin pode. */
function exigirAdminReinicio(usuario: { papel: "colegiado" | "coordenacao" | "sigra" | "admin" }) {
  if (usuario.papel !== "admin")
    throw new Error("Apenas o administrador pode reinicializar o preenchimento.");
}

/**
 * Plano com PDF assinado arquivado é definitivo: não pode ser reinicializado
 * (o assinado fica guardado permanentemente). Entre `ids`, devolve os que
 * ainda NÃO têm assinado, ou seja, os reinicializáveis.
 */
async function semAssinado(ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const comAssinado = await db
    .select({ ofertaId: tables.planoAssinado.ofertaId })
    .from(tables.planoAssinado)
    .where(inArray(tables.planoAssinado.ofertaId, ids));
  const bloqueados = new Set(comAssinado.map((a) => a.ofertaId));
  return ids.filter((id) => !bloqueados.has(id));
}

const ERRO_ASSINADO =
  "Este plano já tem o PDF assinado arquivado e não pode ser reinicializado.";

/**
 * Zera o preenchimento de uma oferta: apaga o conteúdo digitado pelo docente,
 * remove os PDFs gerados (arquivos no Garage (S3) + registros), revoga os links de
 * edição já enviados e volta o status para "aguardando link" — a coordenação
 * precisa gerar e enviar um link novo. Recusa planos já assinados.
 */
export async function reinicializarPreenchimento(
  ofertaId: string,
  _prev: ReinicioEstado,
  _formData: FormData,
): Promise<ReinicioEstado> {
  const cursoId = await cursoDaOferta(ofertaId);
  const usuario = await exigirEdicaoCurso(cursoId);
  exigirAdminReinicio(usuario);
  if ((await semAssinado([ofertaId])).length === 0)
    return { error: ERRO_ASSINADO };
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
  exigirAdminReinicio(usuario);
  const ativo = await semestreDoCurso(cursoId, semestreId);
  if (!ativo) return { ok: true };

  const ofertas = await db
    .select({ id: tables.oferta.id })
    .from(tables.oferta)
    .where(eq(tables.oferta.semestreId, ativo.id));
  // Planos já assinados ficam de fora (arquivados em definitivo).
  const alvos = await semAssinado(ofertas.map((o) => o.id));
  for (const id of alvos) await zerarOferta(id);
  const poupadas = ofertas.length - alvos.length;

  await registrarEvento({
    acao: "oferta.preenchimento_reiniciado",
    entidade: "semestre",
    entidadeId: ativo.id,
    cursoId,
    ator: usuario.nome,
    descricao:
      `Preenchimento reinicializado de ${alvos.length} oferta(s) de ${ativo.ano}/${ativo.numero}` +
      (poupadas > 0 ? ` (${poupadas} já assinada(s), preservada(s))` : ""),
  });
  revalidatePath("/planos-ensino");
  return { ok: true };
}

/**
 * Reinicializa o preenchimento das ofertas escolhidas na coluna "Seleção". Só
 * aceita ofertas do semestre do curso — os ids vêm do cliente. Sem confirmação
 * aqui: a tela pede antes de chamar.
 */
export async function reinicializarSelecionados(
  cursoId: string,
  semestreId: string,
  ofertaIds: string[],
  _prev: ReinicioEstado,
  _formData: FormData,
): Promise<ReinicioEstado> {
  const usuario = await exigirEdicaoCurso(cursoId);
  exigirAdminReinicio(usuario);
  if (ofertaIds.length === 0) return { ok: true };
  const ativo = await semestreDoCurso(cursoId, semestreId);
  if (!ativo) return { ok: true };

  const doSemestre = await db
    .select({ id: tables.oferta.id })
    .from(tables.oferta)
    .where(
      and(
        eq(tables.oferta.semestreId, ativo.id),
        inArray(tables.oferta.id, ofertaIds),
      ),
    );
  // Planos já assinados ficam de fora (arquivados em definitivo).
  const alvos = await semAssinado(doSemestre.map((o) => o.id));
  for (const id of alvos) await zerarOferta(id);
  const poupadas = doSemestre.length - alvos.length;

  await registrarEvento({
    acao: "oferta.preenchimento_reiniciado",
    entidade: "semestre",
    entidadeId: ativo.id,
    cursoId,
    ator: usuario.nome,
    descricao:
      `Preenchimento reinicializado de ${alvos.length} oferta(s) selecionada(s) de ${ativo.ano}/${ativo.numero}` +
      (poupadas > 0 ? ` (${poupadas} já assinada(s), preservada(s))` : ""),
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
  // PDFs gerados não são armazenados; nada a apagar além de resquícios legados.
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

  // O plano assinado nunca é tocado aqui: ofertas com assinado são recusadas
  // antes (`semAssinado`), pois o assinado é arquivado em definitivo.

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
      competenciasHabilidades: null,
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
      aprovadoEm: null,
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
  /** Se informado, gera o link só deste docente (envio individual). */
  apenasProfessorId?: string,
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
  info.disciplina += await sufixoTurmaOferta(ofertaId);

  const professores = (
    await db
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
      .where(eq(tables.ofertaProfessor.ofertaId, ofertaId))
  ).filter((p) => !apenasProfessorId || p.id === apenasProfessorId);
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
 * Gera um novo link e o envia por email a um único docente da oferta (envio ou
 * reenvio individual, pela coluna de link da tabela). Os demais docentes não
 * são notificados nem têm o link alterado.
 */
export async function enviarLinkParaDocente(
  ofertaId: string,
  professorId: string,
  _prev: EnvioEstado,
  _formData: FormData,
): Promise<EnvioEstado> {
  const cursoId = await cursoDaOferta(ofertaId);
  const usuario = await exigirEdicaoCurso(cursoId);
  const preparada = await prepararLinkOferta(
    ofertaId,
    cursoId,
    usuario.nome,
    professorId,
  );
  if (!preparada) return { error: "Docente não encontrado nesta disciplina." };
  await enviarLinksAgrupados([preparada], cursoId);
  revalidatePath("/planos-ensino");
  return { ok: true, docentes: 1 };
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

/** Status em que o docente já tem o link e há submissão pendente (inclui plano devolvido para revisão). */
const STATUS_SEM_SUBMISSAO: StatusOferta[] = [
  "link_enviado",
  "link_aberto",
  "em_preenchimento",
  "em_revisao",
];

/**
 * Lembrete aos docentes cujos planos do semestre já receberam o link mas ainda
 * não foram submetidos. Reaproveita o link ativo de cada docente (sem
 * invalidá-lo nem mexer no status) e manda UM email por docente.
 */
export async function enviarLembretes(
  cursoId: string,
  semestreId: string,
  _prev: EnvioEstado,
  _formData: FormData,
): Promise<EnvioEstado> {
  const usuario = await exigirEdicaoCurso(cursoId);
  const ativo = await semestreDoCurso(cursoId, semestreId);
  if (!ativo) return { ok: true, docentes: 0 };

  const ofertas = await db
    .select({
      id: tables.oferta.id,
      disciplina: tables.disciplina.componenteCurricular,
    })
    .from(tables.oferta)
    .innerJoin(tables.disciplina, eq(tables.oferta.disciplinaId, tables.disciplina.id))
    .where(
      and(
        eq(tables.oferta.semestreId, ativo.id),
        inArray(tables.oferta.status, STATUS_SEM_SUBMISSAO),
      ),
    );

  const semestre = `${ativo.ano}/${ativo.numero}`;
  const porDocente = new Map<
    string,
    { nome: string; email: string; disciplinas: { disciplina: string; url: string }[] }
  >();
  for (const o of ofertas) {
    const nomeDisciplina = o.disciplina + (await sufixoTurmaOferta(o.id));
    for (const p of await docentesDaOferta(o.id)) {
      const chave = p.email.trim().toLowerCase();
      let dest = porDocente.get(chave);
      if (!dest) {
        dest = { nome: p.nome, email: p.email, disciplinas: [] };
        porDocente.set(chave, dest);
      }
      dest.disciplinas.push({
        disciplina: nomeDisciplina,
        url: urlEdicao(await tokenAtivoOuNovo(o.id, p.id)),
      });
    }
  }

  const curso = await cursoPorId(cursoId);
  for (const dest of porDocente.values()) {
    await enviarLembretePreenchimento({
      para: dest.email,
      nomeProfessor: dest.nome,
      semestre,
      disciplinas: dest.disciplinas,
      curso: curso
        ? { nome: curso.nome, emailCoordenacao: curso.emailCoordenacao }
        : undefined,
    });
  }

  await registrarEvento({
    acao: "oferta.lembrete_enviado",
    entidade: "semestre",
    entidadeId: ativo.id,
    cursoId,
    ator: usuario.nome,
    descricao: `Lembrete de preenchimento enviado a ${porDocente.size} docente(s) — ${semestre}`,
    dados: { destinatarios: [...porDocente.values()].map((d) => d.email) },
  });
  return { ok: true, docentes: porDocente.size };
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
    .select({ jwtJti: tables.tokenEdicao.jwtJti, expiraEm: tables.tokenEdicao.expiraEm })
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
  return ativo
    ? assinarTokenEdicao({ ofertaId, professorId, ...ativo })
    : criarTokenEdicao(ofertaId, professorId);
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
 * O colegiado só revisa o que está à espera de revisão: devolver ou validar um
 * plano em qualquer outro estado fica restrito a quem edita o curso. Devolve o
 * erro a mostrar, ou null quando a ação pode seguir.
 */
async function exigirAguardandoRevisaoSeColegiado(
  usuario: { papel: string },
  ofertaId: string,
): Promise<RevisaoEstado> {
  if (usuario.papel !== "colegiado") return null;
  const [o] = await db
    .select({ status: tables.oferta.status })
    .from(tables.oferta)
    .where(eq(tables.oferta.id, ofertaId));
  if (!o || o.status !== "aguardando_revisao")
    return { error: "Este plano não está aguardando análise." };
  return null;
}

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
  const usuario = await exigirRevisaoCurso(cursoId);
  const bloqueio = await exigirAguardandoRevisaoSeColegiado(usuario, ofertaId);
  if (bloqueio) return bloqueio;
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
  info.disciplina += await sufixoTurmaOferta(ofertaId);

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
 * Marca o plano como válido: status "finalizado" (edição fechada). O PDF segue
 * preliminar até a aprovação (`aprovarPlano`), que é o que libera o oficial. O
 * evento "plano.finalizado" entra no histórico do trâmite exibido no PDF. Não
 * há e-mail automático ao docente nesta etapa.
 */
export async function finalizarPlano(
  ofertaId: string,
  _prev: RevisaoEstado,
  _formData: FormData,
): Promise<RevisaoEstado> {
  const cursoId = await cursoDaOferta(ofertaId);
  const usuario = await exigirRevisaoCurso(cursoId);
  const bloqueio = await exigirAguardandoRevisaoSeColegiado(usuario, ofertaId);
  if (bloqueio) return bloqueio;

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
    descricao: `Plano validado — ${await rotuloOferta(ofertaId)}`,
  });

  revalidatePath("/planos-ensino");
  return { ok: true };
}

/** Resultado da aprovação do plano, consumido pela tabela. */
export type AprovacaoEstado = { ok: true } | { error: string };

/**
 * Aprova um plano já validado ("finalizado" → "aprovado"), depois da reunião de
 * colegiado. Restrita a quem edita o curso (coordenação do curso, SIGRA e
 * admin — o colegiado, que valida, não aprova). Só planos validados são
 * aprováveis; a condição de status no UPDATE impede que uma aprovação
 * concorrente (ou um plano que mudou de etapa) seja sobrescrita.
 *
 * É a aprovação que libera o PDF oficial e a coleta para assinatura.
 */
export async function aprovarPlano(ofertaId: string): Promise<AprovacaoEstado> {
  if (!ehUuid(ofertaId)) return { error: "Oferta não encontrada." };
  const cursoId = await cursoDaOferta(ofertaId);
  const usuario = await exigirEdicaoCurso(cursoId);

  const [o] = await db
    .select({ status: tables.oferta.status })
    .from(tables.oferta)
    .where(eq(tables.oferta.id, ofertaId));
  if (!o) return { error: "Oferta não encontrada." };
  if (o.status === "aprovado" || o.status === "coletado_assinatura")
    return { ok: true };
  if (o.status !== "finalizado")
    return { error: "Só planos validados podem ser aprovados." };

  const agora = new Date();
  const feitas = await db
    .update(tables.oferta)
    .set({ status: "aprovado", aprovadoEm: agora, atualizadoEm: agora })
    .where(
      and(
        eq(tables.oferta.id, ofertaId),
        eq(tables.oferta.status, "finalizado"),
      ),
    )
    .returning({ id: tables.oferta.id });
  if (feitas.length === 0)
    return { error: "O plano mudou de etapa; atualize a página e tente de novo." };

  await registrarEvento({
    acao: "plano.aprovado",
    entidade: "oferta",
    entidadeId: ofertaId,
    cursoId,
    ator: usuario.nome,
    descricao: `Plano aprovado — ${await rotuloOferta(ofertaId)}`,
  });
  revalidatePath("/planos-ensino");
  return { ok: true };
}

/** Resultado da aprovação em lote: quantos planos foram de fato aprovados. */
export type AprovacaoLoteEstado =
  | { ok: true; aprovados: number }
  | { error: string };

/**
 * Aprova vários planos validados do semestre de uma vez — os escolhidos na
 * tabela ou, com `ofertaIds` nulo, todos os validados do semestre. Mesma regra de `aprovarPlano`: restrita a quem edita o curso, e só
 * "finalizado" é aprovado — os ids vêm do cliente, então cada um é conferido
 * (formato, semestre do curso e status) e quem não se encaixa é ignorado. A
 * condição de status no UPDATE protege contra mudança concorrente.
 */
export async function aprovarLote(
  cursoId: string,
  semestreId: string,
  /** `null` = todos os validados do semestre (resolvido aqui no servidor). */
  ofertaIds: string[] | null,
): Promise<AprovacaoLoteEstado> {
  const usuario = await exigirEdicaoCurso(cursoId);
  const ids = ofertaIds ? [...new Set(ofertaIds.filter(ehUuid))] : null;
  if (ids !== null && ids.length === 0) return { ok: true, aprovados: 0 };
  const ativo = await semestreDoCurso(cursoId, semestreId);
  if (!ativo) return { error: "Semestre não encontrado." };

  const validadas = await db
    .select({ id: tables.oferta.id })
    .from(tables.oferta)
    .where(
      and(
        eq(tables.oferta.semestreId, ativo.id),
        eq(tables.oferta.status, "finalizado"),
        ...(ids ? [inArray(tables.oferta.id, ids)] : []),
      ),
    );

  const agora = new Date();
  let aprovados = 0;
  for (const { id } of validadas) {
    const feitas = await db
      .update(tables.oferta)
      .set({ status: "aprovado", aprovadoEm: agora, atualizadoEm: agora })
      .where(
        and(eq(tables.oferta.id, id), eq(tables.oferta.status, "finalizado")),
      )
      .returning({ id: tables.oferta.id });
    if (feitas.length === 0) continue;
    aprovados++;
    await registrarEvento({
      acao: "plano.aprovado",
      entidade: "oferta",
      entidadeId: id,
      cursoId,
      ator: usuario.nome,
      descricao: `Plano aprovado — ${await rotuloOferta(id)}`,
    });
  }
  revalidatePath("/planos-ensino");
  return { ok: true, aprovados };
}

/** Resultado da coleta para assinatura, consumido por `useActionState`. */
export type ColetaEstado = { ok: true } | { error: string } | null;

/**
 * Marca o plano como coletado para assinatura: a coordenação baixou o PDF
 * oficial para colher as assinaturas fora do sistema. Só vale a partir de
 * "aprovado" — coletar de novo (já coletado) não faz nada e não reescreve o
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
  if (o.status !== "aprovado")
    return { error: "O plano precisa estar aprovado para ser coletado." };

  const agora = new Date();
  await db
    .update(tables.oferta)
    .set({ status: "coletado_assinatura", coletadoEm: agora, atualizadoEm: agora })
    .where(
      and(
        eq(tables.oferta.id, ofertaId),
        eq(tables.oferta.status, "aprovado"),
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
 * Coleta para assinatura, de uma vez, os planos JÁ APROVADOS do semestre
 * — todos eles (`ofertaIds` nulo) ou apenas os escolhidos na coluna "Seleção".
 * Só "aprovado" é carimbado como coletado (mesma regra da coleta individual);
 * quem já estava coletado só entra no ZIP, sem mudar, e planos ainda em trâmite
 * (inclusive os só validados) são ignorados (o id vem do cliente e nunca
 * dispensa a conferência aqui).
 *
 * Depois de carimbar, garante o PDF vigente de cada oferta: o novo marco entra
 * no histórico do documento, e é esse arquivo que o ZIP entrega.
 */
export async function coletarLoteParaAssinatura(
  cursoId: string,
  semestreId: string,
  /** `null` = todos os aprovados do semestre. */
  ofertaIds: string[] | null,
  /**
   * `true` = só os ainda não coletados. `false` = também os já coletados:
   * eles entram no ZIP sem mudar de status (nem de carimbo).
   */
  somenteNaoColetados: boolean,
  _prev: ColetaLoteEstado,
  _formData: FormData,
): Promise<ColetaLoteEstado> {
  const usuario = await exigirEdicaoCurso(cursoId);
  if (ofertaIds !== null && ofertaIds.length === 0)
    return { ok: true, ofertaIds: [] };
  const ativo = await semestreDoCurso(cursoId, semestreId);
  if (!ativo) return { ok: true, ofertaIds: [] };

  const validadas = await db
    .select({ id: tables.oferta.id, status: tables.oferta.status })
    .from(tables.oferta)
    .where(
      and(
        eq(tables.oferta.semestreId, ativo.id),
        inArray(
          tables.oferta.status,
          somenteNaoColetados
            ? ["aprovado"]
            : ["aprovado", "coletado_assinatura"],
        ),
        ...(ofertaIds ? [inArray(tables.oferta.id, ofertaIds)] : []),
      ),
    );
  if (validadas.length === 0) return { ok: true, ofertaIds: [] };

  const agora = new Date();
  const coletadas: string[] = [];
  // Já coletados (só no modo "todos"/selecionados): apenas entram no ZIP.
  const jaColetados = validadas
    .filter((v) => v.status === "coletado_assinatura")
    .map((v) => v.id);
  for (const { id, status } of validadas) {
    if (status !== "aprovado") continue;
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
        and(eq(tables.oferta.id, id), eq(tables.oferta.status, "aprovado")),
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

  // O ZIP é renderizado na hora pela rota do lote (PDFs não são armazenados).
  const paraZip = [...coletadas, ...jaColetados];

  revalidatePath("/planos-ensino");
  return { ok: true, ofertaIds: paraZip };
}

/** Resultado do envio do plano assinado, consumido por `useActionState`. */
export type AssinadoEstado =
  | { ok: true; substituido: boolean }
  | { error: string }
  | null;

/**
 * Arquiva o PDF do plano JÁ ASSINADO (docente + coordenação), enviado pela
 * coordenação depois da coleta. Só aceita PDF de até 1 MB, conferido pelos
 * magic bytes. Uma oferta tem um único arquivo "titular": reenviar o torna
 * titular o mais recente e PRESERVA o anterior (`plano_assinado_anterior`) —
 * ação restrita à coordenação do curso e registrada no log com ação própria
 * (`plano.assinado_substituido`), para que a troca nunca passe despercebida.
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
      nomeOriginal: tables.planoAssinado.nomeOriginal,
      tamanhoBytes: tables.planoAssinado.tamanhoBytes,
      minioKey: tables.planoAssinado.minioKey,
      enviadoPor: tables.planoAssinado.enviadoPor,
      enviadoEm: tables.planoAssinado.enviadoEm,
    })
    .from(tables.planoAssinado)
    .where(eq(tables.planoAssinado.ofertaId, ofertaId));

  // Substituir troca o titular arquivado: exige o papel de coordenação (a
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
    // O novo vira o titular e o antigo é preservado (registro + objeto no
    // Garage (S3), que NÃO é apagado): planos assinados são permanentes.
    await db.transaction(async (tx) => {
      await tx.insert(tables.planoAssinadoAnterior).values({
        ofertaId,
        nomeOriginal: atual.nomeOriginal,
        tamanhoBytes: atual.tamanhoBytes,
        minioKey: atual.minioKey,
        enviadoPor: atual.enviadoPor,
        enviadoEm: atual.enviadoEm,
        substituidoEm: agora,
        substituidoPor: usuario.nome,
      });
      await tx
        .update(tables.planoAssinado)
        .set(valores)
        .where(eq(tables.planoAssinado.id, atual.id));
    });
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
      ? `Plano assinado SUBSTITUÍDO — ${rotulo} (novo titular: ${validado.nome}; o anterior, ${atual.nomeOriginal}, foi preservado)`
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
  /** Só nos cursos que usam a seção e em submissões feitas depois dela existir. */
  competenciasHabilidades?: string;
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
  "plano.aprovado": "Plano aprovado",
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
  const usuario = await exigirRevisaoCurso(cursoId);
  // O colegiado só enxerga planos à espera de revisão.
  if (await exigirAguardandoRevisaoSeColegiado(usuario, ofertaId)) return [];

  const [o] = await db
    .select({
      competenciasHabilidades: tables.oferta.competenciasHabilidades,
      sigla: tables.curso.sigla,
      curriculo: tables.disciplina.curriculo,
      natureza: tables.disciplina.natureza,
      conteudoProgramatico: tables.oferta.conteudoProgramatico,
      metodologiaEnsino: tables.oferta.metodologiaEnsino,
      controleFreqAvaliacao: tables.oferta.controleFreqAvaliacao,
      parecerRevisao: tables.oferta.parecerRevisao,
      linkAbertoEm: tables.oferta.linkAbertoEm,
      rascunhoSalvoEm: tables.oferta.rascunhoSalvoEm,
      reinicializadoEm: tables.oferta.reinicializadoEm,
    })
    .from(tables.oferta)
    .innerJoin(
      tables.disciplina,
      eq(tables.oferta.disciplinaId, tables.disciplina.id),
    )
    .innerJoin(tables.semestre, eq(tables.oferta.semestreId, tables.semestre.id))
    .innerJoin(tables.curso, eq(tables.semestre.cursoId, tables.curso.id))
    .where(eq(tables.oferta.id, ofertaId));
  if (!o) return [];
  const usaCompetencias = cursoUsaCompetencias(o.sigla, o);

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

    const competenciasHabilidades = usaCompetencias
      ? textoDeDados(l.dados, "competenciasHabilidades")
      : null;
    const conteudoProgramatico = textoDeDados(l.dados, "conteudoProgramatico");
    const metodologiaEnsino = textoDeDados(l.dados, "metodologiaEnsino");
    const controleFreqAvaliacao = textoDeDados(l.dados, "controleFreqAvaliacao");
    const temSubmissao =
      l.acao === "plano.enviado" &&
      (competenciasHabilidades !== null ||
        conteudoProgramatico !== null ||
        metodologiaEnsino !== null ||
        controleFreqAvaliacao !== null);

    eventos.push({
      id: l.id,
      etapa,
      quando: l.criadoEm.toISOString(),
      ator: l.ator,
      submissao: temSubmissao
        ? {
            ...(competenciasHabilidades !== null ? { competenciasHabilidades } : {}),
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
      ...(usaCompetencias
        ? { competenciasHabilidades: o.competenciasHabilidades ?? "" }
        : {}),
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
  /** Só nos cursos que usam a seção (ex.: Engenharia Civil). */
  competenciasHabilidades?: string;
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
  const usuario = await exigirRevisaoCurso(cursoId);
  // O colegiado só enxerga planos à espera de revisão.
  if (await exigirAguardandoRevisaoSeColegiado(usuario, ofertaId)) return null;

  const [o] = await db
    .select({
      competenciasHabilidades: tables.oferta.competenciasHabilidades,
      sigla: tables.curso.sigla,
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
    .innerJoin(tables.semestre, eq(tables.oferta.semestreId, tables.semestre.id))
    .innerJoin(tables.curso, eq(tables.semestre.cursoId, tables.curso.id))
    .where(eq(tables.oferta.id, ofertaId));
  if (!o) return null;
  const d = o.disciplina;
  return {
    ...(cursoUsaCompetencias(o.sigla, d)
      ? { competenciasHabilidades: o.competenciasHabilidades ?? "" }
      : {}),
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

/** Revisão de um plano: o conjunto FINAL de revisores que a coordenação quer. */
export type AlteracaoRevisores = { ofertaId: string; usuarioIds: string[] };

export type SalvarRevisoresEstado =
  | { ok: true; atribuicoes: number; remocoes: number; emails: number }
  | { error: string };

/**
 * Salva, de uma vez, o rascunho de atribuições de revisão feito na tela: para
 * cada plano alterado, o conjunto final de revisores (membros do colegiado ou
 * coordenadores do MESMO curso). O servidor compara com o que está gravado,
 * aplica só as diferenças e registra cada uma no log. Quem foi atribuído agora
 * recebe UM e-mail (com a lista dos seus planos) com o link para
 * /revisar-planos-ensino no semestre dos planos. Os ids vêm do cliente: o
 * semestre, as ofertas e a elegibilidade de cada revisor são conferidos aqui.
 */
export async function salvarAtribuicoesRevisao(
  cursoId: string,
  semestreId: string,
  alteracoes: AlteracaoRevisores[],
): Promise<SalvarRevisoresEstado> {
  const ator = await exigirEdicaoCurso(cursoId);
  const semestre = await semestreDoCurso(cursoId, semestreId);
  if (!semestre) return { error: "Semestre não encontrado." };
  if (alteracoes.length === 0)
    return { ok: true, atribuicoes: 0, remocoes: 0, emails: 0 };

  // Só ofertas deste semestre (e, portanto, deste curso).
  const ofertas = await db
    .select({
      id: tables.oferta.id,
      componente: tables.disciplina.componenteCurricular,
    })
    .from(tables.oferta)
    .innerJoin(
      tables.disciplina,
      eq(tables.oferta.disciplinaId, tables.disciplina.id),
    )
    .where(
      and(
        eq(tables.oferta.semestreId, semestre.id),
        // Só planos aguardando análise ("Plano submetido"/"Revisão submetida")
        // recebem ou perdem analista; os demais são ignorados.
        eq(tables.oferta.status, "aguardando_revisao"),
        inArray(
          tables.oferta.id,
          alteracoes.map((a) => a.ofertaId),
        ),
      ),
    );
  const sufixosTurma = await sufixosDoSemestre(semestre.id);
  const ofertaPorId = new Map(
    ofertas.map((o) => [
      o.id,
      { ...o, componente: `${o.componente}${sufixosTurma.get(o.id) ?? ""}` },
    ]),
  );

  // Revisores elegíveis: colegiado e coordenação ativos do curso, mais admin
  // ativo (que atua em todos os cursos).
  const elegiveis = await db
    .select({
      id: tables.usuario.id,
      nome: tables.usuario.nome,
      email: tables.usuario.email,
    })
    .from(tables.usuario)
    .where(
      and(
        eq(tables.usuario.ativo, true),
        or(
          and(
            eq(tables.usuario.cursoId, cursoId),
            inArray(tables.usuario.papel, ["colegiado", "coordenacao"]),
          ),
          eq(tables.usuario.papel, "admin"),
        ),
      ),
    );
  const elegivelPorId = new Map(elegiveis.map((u) => [u.id, u]));

  const atuais = await db
    .select({
      ofertaId: tables.ofertaRevisor.ofertaId,
      usuarioId: tables.ofertaRevisor.usuarioId,
    })
    .from(tables.ofertaRevisor)
    .where(
      inArray(
        tables.ofertaRevisor.ofertaId,
        ofertas.map((o) => o.id),
      ),
    );
  const atuaisPorOferta = new Map<string, Set<string>>();
  for (const a of atuais) {
    const s = atuaisPorOferta.get(a.ofertaId) ?? new Set<string>();
    s.add(a.usuarioId);
    atuaisPorOferta.set(a.ofertaId, s);
  }

  let atribuicoes = 0;
  let remocoes = 0;
  // Planos atribuídos agora a cada revisor — base dos e-mails.
  const novosPorRevisor = new Map<string, string[]>();

  for (const alt of alteracoes) {
    const oferta = ofertaPorId.get(alt.ofertaId);
    if (!oferta) continue;
    const atual = atuaisPorOferta.get(oferta.id) ?? new Set<string>();
    const desejado = new Set(
      alt.usuarioIds.filter((id) => elegivelPorId.has(id)),
    );

    for (const usuarioId of desejado) {
      if (atual.has(usuarioId)) continue;
      const revisor = elegivelPorId.get(usuarioId)!;
      await db
        .insert(tables.ofertaRevisor)
        .values({ ofertaId: oferta.id, usuarioId })
        .onConflictDoNothing();
      atribuicoes++;
      const lista = novosPorRevisor.get(usuarioId) ?? [];
      lista.push(oferta.componente);
      novosPorRevisor.set(usuarioId, lista);
      await registrarEvento({
        acao: "oferta.revisor_atribuido",
        entidade: "oferta",
        entidadeId: oferta.id,
        cursoId,
        ator: ator.nome,
        descricao: `Análise atribuída a ${revisor.nome} — ${await rotuloOferta(oferta.id)}`,
        dados: { usuarioId },
      });
    }

    for (const usuarioId of atual) {
      if (desejado.has(usuarioId)) continue;
      await db
        .delete(tables.ofertaRevisor)
        .where(
          and(
            eq(tables.ofertaRevisor.ofertaId, oferta.id),
            eq(tables.ofertaRevisor.usuarioId, usuarioId),
          ),
        );
      remocoes++;
      const [removido] = await db
        .select({ nome: tables.usuario.nome })
        .from(tables.usuario)
        .where(eq(tables.usuario.id, usuarioId));
      await registrarEvento({
        acao: "oferta.revisor_removido",
        entidade: "oferta",
        entidadeId: oferta.id,
        cursoId,
        ator: ator.nome,
        descricao: `Análise desatribuída de ${removido?.nome ?? "analista"} — ${await rotuloOferta(oferta.id)}`,
        dados: { usuarioId },
      });
    }
  }

  // Um e-mail por revisor. Falha de SMTP não desfaz a atribuição (já gravada):
  // fica no log do servidor e só deixa de contar nos e-mails enviados.
  const curso = await cursoPorId(cursoId);
  const rotuloSemestre = `${semestre.ano}/${semestre.numero}`;
  const url = urlRevisaoPlanos(semestreParam(semestre));
  let emails = 0;
  for (const [usuarioId, disciplinas] of novosPorRevisor) {
    const revisor = elegivelPorId.get(usuarioId)!;
    try {
      await enviarRevisaoAtribuida({
        para: revisor.email,
        nome: revisor.nome,
        semestre: rotuloSemestre,
        disciplinas: disciplinas.sort((a, b) => a.localeCompare(b, "pt-BR")),
        url,
        curso: curso
          ? { nome: curso.nome, emailCoordenacao: curso.emailCoordenacao }
          : undefined,
      });
      emails++;
    } catch (erro) {
      console.error("[planos-ensino] falha ao avisar revisor da atribuição:", erro);
    }
  }

  revalidatePath("/planos-ensino");
  return { ok: true, atribuicoes, remocoes, emails };
}
