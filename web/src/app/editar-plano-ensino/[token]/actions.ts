"use server";

import { and, asc, eq, gt, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, tables } from "@/db";
import type { StatusOferta } from "@/db/schema";
import { cursoUsaCompetencias } from "@/lib/competencias";
import { planoFinalizado } from "@/lib/plano-status";
import { sanitizarHtmlEditor } from "@/lib/sanitize";
import { verificarTokenEdicao } from "@/lib/token";
import { registrarEvento } from "@/lib/log";
import { formatarCarimbo } from "@/lib/carimbo";
import { sufixoTurmaOferta } from "@/lib/oferta";

/**
 * Rótulo da oferta e ator para a auditoria do fluxo de edição via link mágico.
 * Como o token é por docente, o ator é o professor específico que abriu o link.
 */
async function contextoAuditoria(ofertaId: string, professorId: string) {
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
  const [docente] = await db
    .select({ nome: tables.professor.nome })
    .from(tables.professor)
    .where(eq(tables.professor.id, professorId));
  const turma = await sufixoTurmaOferta(ofertaId);
  const rotulo = info
    ? `"${info.disciplina}${turma}" em ${info.ano}/${info.numero}`
    : "oferta desconhecida";
  const ator = docente ? `${docente.nome} (via link)` : "docente (via link)";
  return { rotulo, ator };
}

/**
 * Marca o tour de onboarding como visto para o docente que abriu o link (o
 * token identifica o professor). Best-effort: falha silenciosa apenas faz o
 * tour reaparecer no próximo acesso.
 */
export async function marcarTutorialVisto(token: string): Promise<void> {
  const auth = await verificarTokenEdicao(token);
  if (!auth) return;

  await db
    .update(tables.professor)
    .set({ tutorialEditorVistoEm: new Date() })
    .where(eq(tables.professor.id, auth.professorId));
}

/** Janela em que um co-docente ainda conta como "com o editor aberto". */
const JANELA_PRESENCA_MS = 75_000;

/**
 * Batimento da tela de edição: registra que ESTE docente está com o plano
 * aberto agora e devolve os nomes dos OUTROS docentes da oferta que também
 * estão (sinal recente). Alimenta o banner de edição simultânea; é só um
 * aviso, não bloqueia nada. Falhas devolvem lista vazia para não incomodar.
 */
export async function registrarPresenca(token: string): Promise<string[]> {
  try {
    const auth = await verificarTokenEdicao(token);
    if (!auth) return [];
    const { ofertaId, professorId } = auth;
    const agora = new Date();

    await db
      .update(tables.ofertaProfessor)
      .set({ presencaEm: agora })
      .where(
        and(
          eq(tables.ofertaProfessor.ofertaId, ofertaId),
          eq(tables.ofertaProfessor.professorId, professorId),
        ),
      );

    const limite = new Date(agora.getTime() - JANELA_PRESENCA_MS);
    const outros = await db
      .select({ nome: tables.professor.nome })
      .from(tables.ofertaProfessor)
      .innerJoin(
        tables.professor,
        eq(tables.ofertaProfessor.professorId, tables.professor.id),
      )
      .where(
        and(
          eq(tables.ofertaProfessor.ofertaId, ofertaId),
          ne(tables.ofertaProfessor.professorId, professorId),
          gt(tables.ofertaProfessor.presencaEm, limite),
        ),
      )
      .orderBy(asc(tables.professor.nome));
    return outros.map((o) => o.nome);
  } catch {
    return [];
  }
}

export type EditarFormState =
  | { ok: true; mensagem: string; salvoEm?: string; enviadoEm?: string }
  | { ok: false; erro: string }
  | undefined;

/** O curso da oferta usa "Competências e Habilidades"? Decidido no servidor. */
async function ofertaUsaCompetencias(ofertaId: string): Promise<boolean> {
  const [row] = await db
    .select({
      sigla: tables.curso.sigla,
      curriculo: tables.disciplina.curriculo,
      natureza: tables.disciplina.natureza,
    })
    .from(tables.oferta)
    .innerJoin(
      tables.disciplina,
      eq(tables.oferta.disciplinaId, tables.disciplina.id),
    )
    .innerJoin(tables.semestre, eq(tables.oferta.semestreId, tables.semestre.id))
    .innerJoin(tables.curso, eq(tables.semestre.cursoId, tables.curso.id))
    .where(eq(tables.oferta.id, ofertaId));
  return row ? cursoUsaCompetencias(row.sigla, row) : false;
}

function extrairCampos(formData: FormData, usaCompetencias: boolean) {
  return {
    // Fora dos cursos que usam o campo, ele nunca entra (nem se o cliente mandar).
    ...(usaCompetencias
      ? {
          competenciasHabilidades: sanitizarHtmlEditor(
            String(formData.get("competenciasHabilidades") ?? ""),
          ),
        }
      : {}),
    conteudoProgramatico: sanitizarHtmlEditor(
      String(formData.get("conteudoProgramatico") ?? ""),
    ),
    metodologiaEnsino: sanitizarHtmlEditor(
      String(formData.get("metodologiaEnsino") ?? ""),
    ),
    controleFreqAvaliacao: sanitizarHtmlEditor(
      String(formData.get("controleFreqAvaliacao") ?? ""),
    ),
  };
}

/** Teto de HTML por campo do editor (texto absurdamente longo só quebra o PDF). */
const MAX_CAMPO_HTML = 30_000;

function erroTamanhoCampos(
  campos: ReturnType<typeof extrairCampos>,
): string | null {
  const excedeu = Object.values(campos).some((v) => v.length > MAX_CAMPO_HTML);
  return excedeu
    ? "Um dos campos está longo demais. Resuma o texto (limite de cerca de 30 mil caracteres por campo)."
    : null;
}

/** HTML "vazio" do editor (ex.: "<p></p>") não conta como preenchido. */
function temConteudo(html: string): boolean {
  return html.replace(/<[^>]+>/g, "").trim().length > 0;
}

/**
 * Enquanto o plano aguarda revisão (ou já foi finalizado) ele fica bloqueado
 * para o docente. Se a coordenação devolver para ajustes (`em_revisao`), o
 * plano reabre e volta a aceitar gravação. A checagem é feita aqui, e não só na
 * UI, porque o link mágico continua válido e não há sessão para confiar só no
 * cliente. Retorna o status atual para as guardas de transição de quem chama.
 */
async function statusOferta(ofertaId: string): Promise<StatusOferta | null> {
  const [o] = await db
    .select({ status: tables.oferta.status })
    .from(tables.oferta)
    .where(eq(tables.oferta.id, ofertaId));
  return o?.status ?? null;
}

function planoBloqueado(status: StatusOferta | null): boolean {
  return status === "aguardando_revisao" || (status !== null && planoFinalizado(status));
}

const ERRO_BLOQUEADO =
  "Este plano já foi enviado à coordenação e não pode mais ser editado.";

export async function salvarRascunho(
  token: string,
  _prev: EditarFormState,
  formData: FormData,
): Promise<EditarFormState> {
  const auth = await verificarTokenEdicao(token);
  if (!auth) return { ok: false, erro: "Link inválido ou expirado." };
  const { ofertaId, professorId } = auth;
  const status = await statusOferta(ofertaId);
  if (planoBloqueado(status)) return { ok: false, erro: ERRO_BLOQUEADO };

  // Salvar rascunho avança para "em_preenchimento", exceto durante uma revisão
  // devolvida (`em_revisao`): aí o plano segue no ciclo de correção até o
  // docente reenviar, então mantemos o status e só atualizamos o carimbo.
  const campos = extrairCampos(formData, await ofertaUsaCompetencias(ofertaId));
  const erroTam = erroTamanhoCampos(campos);
  if (erroTam) return { ok: false, erro: erroTam };

  const agora = new Date();
  await db
    .update(tables.oferta)
    .set({
      ...campos,
      ...(status === "em_revisao" ? {} : { status: "em_preenchimento" }),
      rascunhoSalvoEm: agora,
      atualizadoEm: agora,
    })
    .where(eq(tables.oferta.id, ofertaId));

  const { rotulo, ator } = await contextoAuditoria(ofertaId, professorId);
  await registrarEvento({
    acao: "plano.rascunho_salvo",
    entidade: "oferta",
    entidadeId: ofertaId,
    descricao: `Rascunho do plano salvo — ${rotulo}`,
    ator,
  });

  revalidatePath(`/editar-plano-ensino/${token}`);
  return {
    ok: true,
    mensagem: "Rascunho salvo.",
    salvoEm: formatarCarimbo(agora),
  };
}

export async function enviarPlano(
  token: string,
  _prev: EditarFormState,
  formData: FormData,
): Promise<EditarFormState> {
  const auth = await verificarTokenEdicao(token);
  if (!auth) return { ok: false, erro: "Link inválido ou expirado." };
  const { ofertaId, professorId } = auth;
  if (planoBloqueado(await statusOferta(ofertaId)))
    return { ok: false, erro: ERRO_BLOQUEADO };

  const campos = extrairCampos(formData, await ofertaUsaCompetencias(ofertaId));
  const erroTam = erroTamanhoCampos(campos);
  if (erroTam) return { ok: false, erro: erroTam };

  if (
    campos.competenciasHabilidades !== undefined &&
    !temConteudo(campos.competenciasHabilidades)
  )
    return { ok: false, erro: "Preencha as Competências e Habilidades." };
  if (!temConteudo(campos.conteudoProgramatico))
    return { ok: false, erro: "Preencha o Conteúdo Programático." };
  if (!temConteudo(campos.metodologiaEnsino))
    return { ok: false, erro: "Preencha a Metodologia de Ensino." };
  if (!temConteudo(campos.controleFreqAvaliacao))
    return {
      ok: false,
      erro: "Preencha o Controle de Frequência e Critérios de Avaliação.",
    };

  const agora = new Date();
  await db
    .update(tables.oferta)
    .set({
      ...campos,
      status: "aguardando_revisao",
      submetidoEm: agora,
      atualizadoEm: agora,
    })
    .where(eq(tables.oferta.id, ofertaId));

  const { rotulo, ator } = await contextoAuditoria(ofertaId, professorId);
  await registrarEvento({
    acao: "plano.enviado",
    entidade: "oferta",
    entidadeId: ofertaId,
    descricao: `Plano enviado à coordenação — ${rotulo}`,
    ator,
    // Cópia congelada do que foi submetido: a oferta guarda só a versão
    // corrente, então é daqui que sai o conteúdo de cada submissão anterior no
    // histórico do plano (tela de revisão).
    dados: campos,
  });

  revalidatePath(`/editar-plano-ensino/${token}`);
  return {
    ok: true,
    mensagem: "Plano enviado à coordenação. Obrigado!",
    enviadoEm: formatarCarimbo(agora),
  };
}
