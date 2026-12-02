"use server";

import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { asc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, tables } from "@/db";
import type { StatusSolicitacao } from "@/db/schema";
import { exigirEdicaoCurso, exigirUsuario } from "@/lib/auth";
import { cursoDaSolicitacao, cursoPorId } from "@/lib/cursos";
import { listarCatalogoDisciplinas } from "@/lib/disciplinas-opcoes";
import { registrarEvento } from "@/lib/log";
import { enviarParecerSolicitacao } from "@/lib/mailer";
import { s3, S3_BUCKET } from "@/lib/s3";
import {
  disciplinasConfirmaveis,
  ROTULO_STATUS,
  ROTULO_TIPO,
  STATUS_FINAIS,
} from "@/lib/solicitacoes";

/** Semestre pelo id, ou null. As actions de janela recebem o alvo explícito. */
async function buscarSemestre(id: string) {
  const [s] = await db
    .select()
    .from(tables.semestre)
    .where(eq(tables.semestre.id, id));
  return s ?? null;
}

/** Abre/fecha a janela de solicitações do semestre informado. */
export async function alternarJanela(semestreId: string) {
  const ativo = await buscarSemestre(semestreId);
  if (!ativo) return;
  const usuario = await exigirEdicaoCurso(ativo.cursoId);

  const abrir = !ativo.inscricoesAbertas;
  await db
    .update(tables.semestre)
    .set({ inscricoesAbertas: abrir })
    .where(eq(tables.semestre.id, ativo.id));

  await registrarEvento({
    acao: abrir ? "solicitacao.janela_aberta" : "solicitacao.janela_fechada",
    entidade: "semestre",
    entidadeId: ativo.id,
    cursoId: ativo.cursoId,
    ator: usuario.nome,
    descricao: `Solicitações de inscrição ${abrir ? "abertas" : "fechadas"} para ${ativo.ano}/${ativo.numero}`,
  });

  revalidatePath("/inscricoes-periodicas");
  revalidatePath("/inscricao-periodica-formulario");
}

const fmtProgramacao = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

/**
 * Programa a inversão da janela para um instante futuro. O alvo é o oposto do
 * estado atual: janela aberta → programa fechamento; fechada → programa
 * abertura. A efetivação é preguiçosa (ver lib/semestre.ts).
 */
export async function programarJanela(semestreId: string, formData: FormData) {
  const ativo = await buscarSemestre(semestreId);
  if (!ativo) return;
  const usuario = await exigirEdicaoCurso(ativo.cursoId);

  const quando = new Date(String(formData.get("quando") ?? ""));
  if (Number.isNaN(quando.getTime()) || quando.getTime() <= Date.now()) return;

  const abrir = !ativo.inscricoesAbertas;
  await db
    .update(tables.semestre)
    .set({ inscricoesProgramadoEm: quando, inscricoesProgramadoAbrir: abrir })
    .where(eq(tables.semestre.id, ativo.id));

  await registrarEvento({
    acao: "solicitacao.janela_programada",
    entidade: "semestre",
    entidadeId: ativo.id,
    cursoId: ativo.cursoId,
    ator: usuario.nome,
    descricao: `${abrir ? "Abertura" : "Fechamento"} das solicitações programado para ${fmtProgramacao.format(quando)} — ${ativo.ano}/${ativo.numero}`,
    dados: { quando: quando.toISOString(), abrir },
  });

  revalidatePath("/inscricoes-periodicas");
  revalidatePath("/inscricao-periodica-formulario");
}

/** Remove a programação pendente da janela do semestre informado. */
export async function limparProgramacao(semestreId: string) {
  const ativo = await buscarSemestre(semestreId);
  if (!ativo || !ativo.inscricoesProgramadoEm) return;
  const usuario = await exigirEdicaoCurso(ativo.cursoId);

  await db
    .update(tables.semestre)
    .set({ inscricoesProgramadoEm: null, inscricoesProgramadoAbrir: null })
    .where(eq(tables.semestre.id, ativo.id));

  await registrarEvento({
    acao: "solicitacao.programacao_removida",
    entidade: "semestre",
    entidadeId: ativo.id,
    cursoId: ativo.cursoId,
    ator: usuario.nome,
    descricao: `Programação da janela de solicitações removida — ${ativo.ano}/${ativo.numero}`,
  });

  revalidatePath("/inscricoes-periodicas");
  revalidatePath("/inscricao-periodica-formulario");
}

const parecerSchema = z.object({
  id: z.string().uuid(),
  status: z.enum([
    "recebida",
    "em_analise",
    "atendida",
    "parcialmente_atendida",
    "nao_atendida",
  ] as const satisfies readonly StatusSolicitacao[]),
  resposta: z.string().trim(),
  notasInternas: z.string().trim(),
});

export type ParecerFormState =
  | { ok: true; mensagem: string }
  | { ok: false; erro: string }
  | undefined;

function extrairParecer(formData: FormData) {
  return parecerSchema.safeParse({
    id: formData.get("id"),
    status: formData.get("status"),
    resposta: formData.get("resposta") ?? "",
    notasInternas: formData.get("notasInternas") ?? "",
  });
}

async function buscarSolicitacao(id: string) {
  const [s] = await db
    .select()
    .from(tables.solicitacao)
    .where(eq(tables.solicitacao.id, id));
  return s ?? null;
}

export type SolicitacaoDetalhe = {
  solicitacao: typeof tables.solicitacao.$inferSelect;
  semestre: typeof tables.semestre.$inferSelect;
  anexos: (typeof tables.solicitacaoAnexo.$inferSelect)[];
  catalogoDisciplinas: string[];
} | null;

/** Dados completos de uma solicitação para o modal de análise da tabela. */
export async function buscarSolicitacaoDetalhe(
  id: string,
): Promise<SolicitacaoDetalhe> {
  const [row] = await db
    .select({ solicitacao: tables.solicitacao, semestre: tables.semestre })
    .from(tables.solicitacao)
    .innerJoin(
      tables.semestre,
      eq(tables.solicitacao.semestreId, tables.semestre.id),
    )
    .where(eq(tables.solicitacao.id, id));
  if (!row) return null;
  // Também bloqueia a LEITURA: visualização e coordenação de outro curso não
  // enxergam solicitações fora do seu curso.
  await exigirEdicaoCurso(row.semestre.cursoId);

  const anexos = await db
    .select()
    .from(tables.solicitacaoAnexo)
    .where(eq(tables.solicitacaoAnexo.solicitacaoId, id))
    .orderBy(asc(tables.solicitacaoAnexo.tipo));

  const catalogoDisciplinas = await listarCatalogoDisciplinas(
    row.semestre.cursoId,
  );

  return { ...row, anexos, catalogoDisciplinas };
}

/**
 * Remove definitivamente uma solicitação (e seus anexos, no banco e no
 * bucket S3). O registro de que ela foi recebida permanece na trilha de
 * auditoria — `log_atividade` não tem FK para sobreviver a esta exclusão.
 */
export async function removerSolicitacao(id: string) {
  const usuario = await exigirUsuario("admin");
  const s = await buscarSolicitacao(id);
  if (!s) return;
  const cursoId = await cursoDaSolicitacao(id);

  const anexos = await db
    .select({ minioKey: tables.solicitacaoAnexo.minioKey })
    .from(tables.solicitacaoAnexo)
    .where(eq(tables.solicitacaoAnexo.solicitacaoId, id));

  await db.delete(tables.solicitacao).where(eq(tables.solicitacao.id, id));

  await registrarEvento({
    acao: "solicitacao.removida",
    entidade: "solicitacao",
    entidadeId: id,
    cursoId,
    ator: usuario.nome,
    descricao: `Solicitação removida — ${s.protocolo} de ${s.nomeCompleto}`,
    dados: {
      protocolo: s.protocolo,
      nomeCompleto: s.nomeCompleto,
      matricula: s.matricula,
      status: s.status,
    },
  });

  await Promise.all(
    anexos.map(({ minioKey }) =>
      s3
        .send(new DeleteObjectCommand({ Bucket: S3_BUCKET, Key: minioKey }))
        .catch((e) => {
          console.error(`falha ao remover anexo ${minioKey} do Garage (S3)`, e);
        }),
    ),
  );

  revalidatePath("/inscricoes-periodicas");
  revalidatePath(`/inscricoes-periodicas/${id}`);
}

/**
 * Marca/desmarca uma disciplina (de `disciplinasMatricula` ou a optativa de
 * outro curso) como efetivamente matriculada. Salva imediatamente (sem
 * esperar o parecer) para que, quando a coordenação concluir e notificar, o
 * email já saia com a marcação mais recente.
 */
export async function alternarDisciplinaMatriculada(
  id: string,
  disciplina: string,
  matriculada: boolean,
) {
  const s = await buscarSolicitacao(id);
  if (!s) return;
  const cursoId = await cursoDaSolicitacao(id);
  await exigirEdicaoCurso(cursoId);

  const catalogo = await listarCatalogoDisciplinas(cursoId);
  const validas = new Set(disciplinasConfirmaveis(s, catalogo));
  if (!validas.has(disciplina)) return;

  const atuais = new Set(s.disciplinasMatriculaConfirmadas ?? []);
  if (matriculada) atuais.add(disciplina);
  else atuais.delete(disciplina);

  await db
    .update(tables.solicitacao)
    .set({
      disciplinasMatriculaConfirmadas: [...atuais],
      // Mesma regra do parecer: uma solicitação "recebida" que recebe
      // qualquer alteração passa a "em análise" automaticamente.
      ...(s.status === "recebida" ? { status: "em_analise" as const } : {}),
    })
    .where(eq(tables.solicitacao.id, id));

  revalidatePath(`/inscricoes-periodicas/${id}`);
}

/**
 * Marca/desmarca que o discente possui necessidades especiais. Dado sensível
 * e discricionário da coordenação — propositalmente sem `registrarEvento`
 * (não deve aparecer na trilha de auditoria de `/atividade`) e aplicado a
 * TODAS as solicitações da mesma matrícula, não só a atual, para manter a
 * sinalização consistente entre as solicitações já enviadas pelo discente.
 */
export async function alternarNecessidadesEspeciais(
  id: string,
  marcado: boolean,
) {
  const s = await buscarSolicitacao(id);
  if (!s) return;
  await exigirEdicaoCurso(await cursoDaSolicitacao(id));

  await db
    .update(tables.solicitacao)
    .set({ necessidadesEspeciais: marcado })
    .where(eq(tables.solicitacao.matricula, s.matricula));

  revalidatePath(`/inscricoes-periodicas/${id}`);
  revalidatePath("/inscricoes-periodicas");
}

/** Salva status/resposta como rascunho — não envia email. */
export async function salvarParecer(
  _prev: ParecerFormState,
  formData: FormData,
): Promise<ParecerFormState> {
  const parsed = extrairParecer(formData);
  if (!parsed.success) return { ok: false, erro: parsed.error.issues[0].message };
  const { id, status, resposta, notasInternas } = parsed.data;

  const s = await buscarSolicitacao(id);
  if (!s) return { ok: false, erro: "Solicitação não encontrada." };
  const cursoId = await cursoDaSolicitacao(id);
  const usuario = await exigirEdicaoCurso(cursoId);

  // Uma solicitação "recebida" ainda não foi tocada pela coordenação — ao
  // salvar qualquer alteração real (sem que o status tenha sido trocado
  // manualmente no seletor), ela passa a "em análise" automaticamente.
  const alterouAlgo =
    resposta !== (s.resposta ?? "") ||
    notasInternas !== (s.notasInternas ?? "") ||
    status !== s.status;
  const novoStatus =
    status === "recebida" && alterouAlgo ? "em_analise" : status;

  await db
    .update(tables.solicitacao)
    .set({
      status: novoStatus,
      resposta: resposta || null,
      notasInternas: notasInternas || null,
      atualizadoEm: new Date(),
    })
    .where(eq(tables.solicitacao.id, id));

  await registrarEvento({
    acao: "solicitacao.parecer_salvo",
    entidade: "solicitacao",
    entidadeId: id,
    cursoId,
    ator: usuario.nome,
    descricao: `Parecer salvo (${ROTULO_STATUS[novoStatus]}) — solicitação ${s.protocolo} de ${s.nomeCompleto}`,
    dados: { protocolo: s.protocolo, status: novoStatus },
  });

  revalidatePath(`/inscricoes-periodicas/${id}`);
  revalidatePath("/inscricoes-periodicas");
  return { ok: true, mensagem: "Parecer salvo (rascunho, sem email)." };
}

/** Conclui o parecer e envia o email de resposta ao discente. */
export async function concluirENotificar(
  _prev: ParecerFormState,
  formData: FormData,
): Promise<ParecerFormState> {
  const parsed = extrairParecer(formData);
  if (!parsed.success) return { ok: false, erro: parsed.error.issues[0].message };
  const { id, status, resposta, notasInternas } = parsed.data;

  if (!STATUS_FINAIS.includes(status))
    return {
      ok: false,
      erro: "Para concluir, escolha um parecer final (deferida, parcialmente deferida ou indeferida).",
    };
  const s = await buscarSolicitacao(id);
  if (!s) return { ok: false, erro: "Solicitação não encontrada." };
  const cursoId = await cursoDaSolicitacao(id);
  const usuario = await exigirEdicaoCurso(cursoId);
  if (s.respondidaEm)
    return { ok: false, erro: "Esta solicitação já foi concluída e notificada." };

  await db
    .update(tables.solicitacao)
    .set({
      status,
      resposta: resposta || null,
      notasInternas: notasInternas || null,
      respondidaEm: new Date(),
      atualizadoEm: new Date(),
    })
    .where(eq(tables.solicitacao.id, id));

  const catalogo = await listarCatalogoDisciplinas(cursoId);
  const confirmadas = new Set(s.disciplinasMatriculaConfirmadas ?? []);
  const disciplinasMatricula = disciplinasConfirmaveis(s, catalogo).map((nome) => ({
    nome,
    matriculado: confirmadas.has(nome),
  }));

  const curso = await cursoPorId(cursoId);
  await enviarParecerSolicitacao({
    para: s.email,
    nome: s.nomeCompleto,
    protocolo: s.protocolo,
    tipoRotulo:
      s.tipo === "outro" ? `Outro: ${s.tipoOutro ?? ""}` : ROTULO_TIPO[s.tipo],
    status,
    statusRotulo: ROTULO_STATUS[status],
    resposta,
    disciplinasMatricula: disciplinasMatricula.length
      ? disciplinasMatricula
      : undefined,
    curso: curso
      ? { nome: curso.nome, emailCoordenacao: curso.emailCoordenacao }
      : undefined,
  });

  await registrarEvento({
    acao: "solicitacao.concluida",
    entidade: "solicitacao",
    entidadeId: id,
    cursoId,
    ator: usuario.nome,
    descricao: `Parecer concluído e notificado (${ROTULO_STATUS[status]}) — solicitação ${s.protocolo} de ${s.nomeCompleto}`,
    dados: { protocolo: s.protocolo, status, email: s.email },
  });

  revalidatePath(`/inscricoes-periodicas/${id}`);
  revalidatePath("/inscricoes-periodicas");
  return {
    ok: true,
    mensagem: `Parecer concluído. Email enviado para ${s.email}.`,
  };
}
