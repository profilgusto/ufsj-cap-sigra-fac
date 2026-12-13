"use server";

import { eq, inArray, or } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ehUuid } from "@/lib/uuid";
import { db, tables } from "@/db";
import type { ReferenciaBibliografica } from "@/db/schema";
import { isForeignKeyViolation, isUniqueViolation } from "@/lib/db-errors";
import { registrarEvento } from "@/lib/log";
import {
  exigirEdicaoCurso,
  exigirUsuario,
  podeApagarDisciplinas,
  apagaApenasOptativas,
  podeEditarCurso,
} from "@/lib/auth";
import { cursoDaDisciplina } from "@/lib/cursos";
import {
  ehDisciplinaOptativa,
  periodoDaDisciplina,
} from "@/lib/disciplina-optativa";
import { renderizarPdf } from "@/lib/gerar-pdf";
import type { DadosPlano } from "@/lib/plano-html";
import { candidatasDe } from "./requisitos";
import type { DisciplinaDetalheDados } from "./disciplina-detalhe";

/** Executor mínimo compartilhado por `db` e por uma transação (`tx`). */
type Executor = Pick<typeof db, "delete" | "insert">;

/**
 * Reescreve as equivalências de uma disciplina: apaga todas as linhas que a
 * tocam e reinsere um par canônico (a_id < b_id) para cada equivalente. Como a
 * relação é simétrica e cada par é único, a visão fica consistente a partir de
 * qualquer um dos lados. Não registra evento nem revalida — quem chama decide.
 */
async function reconciliarEquivalentes(
  exec: Executor,
  disciplinaId: string,
  equivalenteIds: string[],
) {
  const ids = [
    ...new Set(equivalenteIds.filter((id) => id && id !== disciplinaId)),
  ];
  await exec
    .delete(tables.disciplinaEquivalencia)
    .where(
      or(
        eq(tables.disciplinaEquivalencia.disciplinaAId, disciplinaId),
        eq(tables.disciplinaEquivalencia.disciplinaBId, disciplinaId),
      ),
    );
  if (ids.length > 0) {
    await exec
      .insert(tables.disciplinaEquivalencia)
      .values(
        ids.map((outro) => {
          const [a, b] =
            disciplinaId < outro
              ? [disciplinaId, outro]
              : [outro, disciplinaId];
          return { disciplinaAId: a, disciplinaBId: b };
        }),
      )
      .onConflictDoNothing();
  }
}

/** Lê o campo "equivalentes" do form (ids separados por vírgula). */
function lerEquivalentes(formData: FormData): string[] {
  return String(formData.get("equivalentes") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Mantém apenas os ids de disciplinas do curso informado — equivalência é
 * intra-curso (entre currículos do MESMO curso, Tabela 2 do PPC).
 */
async function filtrarEquivalentesDoCurso(
  cursoId: string,
  ids: string[],
): Promise<string[]> {
  if (ids.length === 0) return [];
  const linhas = await db
    .select({ id: tables.disciplina.id, cursoId: tables.ppc.cursoId })
    .from(tables.disciplina)
    .innerJoin(tables.ppc, eq(tables.disciplina.ppcId, tables.ppc.id))
    .where(inArray(tables.disciplina.id, ids));
  return linhas.filter((l) => l.cursoId === cursoId).map((l) => l.id);
}

/**
 * Atualiza as disciplinas equivalentes de uma disciplina (chamada tanto pela
 * edição inline na visão de equivalências quanto pelos formulários). Registra na
 * trilha de auditoria e revalida a página.
 */
export async function atualizarEquivalentes(
  disciplinaId: string,
  equivalenteIds: string[],
) {
  const cursoId = await cursoDaDisciplina(disciplinaId);
  const usuario = await exigirEdicaoCurso(cursoId);
  const [disc] = await db
    .select({ nome: tables.disciplina.componenteCurricular })
    .from(tables.disciplina)
    .where(eq(tables.disciplina.id, disciplinaId));
  if (!disc) return;

  const doCurso = await filtrarEquivalentesDoCurso(cursoId, equivalenteIds);

  await db.transaction(async (tx) => {
    await reconciliarEquivalentes(tx, disciplinaId, doCurso);
    await registrarEvento(
      {
        acao: "disciplina.equivalencia_atualizada",
        entidade: "disciplina",
        entidadeId: disciplinaId,
        cursoId,
        ator: usuario.nome,
        descricao: `Equivalências de "${disc.nome}" atualizadas (${doCurso.length} disciplina(s))`,
        dados: { equivalentes: doCurso },
      },
      tx,
    );
  });

  revalidatePath("/disciplinas");
  revalidatePath(`/disciplinas/${disciplinaId}`);
}

/**
 * Detalhes completos de uma disciplina (campos + requisitos + equivalentes)
 * para o modal sobreposto aberto da caixa de informações rápidas. Reúne os
 * mesmos dados que a página `/disciplinas/[id]` monta no servidor.
 */
export async function buscarDisciplinaDetalhe(
  id: string,
): Promise<DisciplinaDetalheDados | null> {
  if (!ehUuid(id)) return null;
  // Sem exigir login: o portal público (`/`) abre estes detalhes. São dados do
  // catálogo do PPC (ementa, bibliografia), os mesmos do PDF público do curso.

  const [d] = await db
    .select()
    .from(tables.disciplina)
    .where(eq(tables.disciplina.id, id));
  if (!d) return null;

  // Demais disciplinas do mesmo PPC: candidatas a serem citadas nos requisitos.
  const irmas = await db
    .select({
      id: tables.disciplina.id,
      componenteCurricular: tables.disciplina.componenteCurricular,
    })
    .from(tables.disciplina)
    .where(eq(tables.disciplina.ppcId, d.ppcId));
  const candidatas = candidatasDe(irmas, d.id);

  // Equivalentes do outro currículo (relação simétrica: pode estar em qualquer
  // das duas colunas do par).
  const pares = await db
    .select()
    .from(tables.disciplinaEquivalencia)
    .where(
      or(
        eq(tables.disciplinaEquivalencia.disciplinaAId, d.id),
        eq(tables.disciplinaEquivalencia.disciplinaBId, d.id),
      ),
    );
  const idsEquiv = pares.map((p) =>
    p.disciplinaAId === d.id ? p.disciplinaBId : p.disciplinaAId,
  );
  const equivalentes = idsEquiv.length
    ? await db
        .select({
          id: tables.disciplina.id,
          nome: tables.disciplina.componenteCurricular,
        })
        .from(tables.disciplina)
        .where(inArray(tables.disciplina.id, idsEquiv))
    : [];

  return {
    id: d.id,
    componenteCurricular: d.componenteCurricular,
    curriculo: d.curriculo,
    periodo: d.periodo,
    natureza: d.natureza,
    unidadeAcademica: d.unidadeAcademica,
    grau: d.grau,
    codigoSigaa: d.codigoSigaa,
    chTeorica: d.chTeorica,
    chPratica: d.chPratica,
    chTotal: d.chTotal,
    preRequisito: d.preRequisito,
    correquisito: d.correquisito,
    ementa: d.ementa,
    objetivos: d.objetivos,
    bibliografiaBasica: d.bibliografiaBasica,
    bibliografiaComplementar: d.bibliografiaComplementar,
    candidatas,
    equivalentes,
  };
}

/** Marca/desmarca a conferência humana da extração do PPC (§8 do doc). */
export async function setRevisado(disciplinaId: string, revisado: boolean) {
  const cursoId = await cursoDaDisciplina(disciplinaId);
  const usuario = await exigirEdicaoCurso(cursoId);
  const [atualizada] = await db
    .update(tables.disciplina)
    .set({ revisado })
    .where(eq(tables.disciplina.id, disciplinaId))
    .returning({ nome: tables.disciplina.componenteCurricular });
  if (atualizada) {
    await registrarEvento({
      acao: "disciplina.revisada",
      entidade: "disciplina",
      entidadeId: disciplinaId,
      cursoId,
      ator: usuario.nome,
      descricao: `Disciplina "${atualizada.nome}" marcada como ${
        revisado ? "revisada" : "não revisada"
      }`,
      dados: { revisado },
    });
  }
  revalidatePath("/disciplinas");
  revalidatePath(`/disciplinas/${disciplinaId}`);
}

/**
 * Converte o JSON do editor de bibliografia (`Segmento[][]`, uma linha por
 * referência, com negrito opcional) na estrutura de segmentos do banco.
 * Defensivo: entradas malformadas viram lista vazia (o schema rejeita).
 */
function parseBibliografia(raw: string): ReferenciaBibliografica[] {
  let linhas: unknown;
  try {
    linhas = JSON.parse(raw || "[]");
  } catch {
    return [];
  }
  if (!Array.isArray(linhas)) return [];

  const refs: ReferenciaBibliografica[] = [];
  for (const linha of linhas) {
    if (!Array.isArray(linha)) continue;
    const segmentos = linha
      .filter(
        (s): s is { texto: string; bold?: boolean; italic?: boolean } =>
          !!s && typeof s.texto === "string" && s.texto.length > 0,
      )
      .map((s) => ({
        texto: s.texto,
        ...(s.bold ? { bold: true } : {}),
        ...(s.italic ? { italic: true } : {}),
      }));
    if (segmentos.some((s) => s.texto.trim() !== "")) {
      refs.push({ ordem: refs.length + 1, segmentos });
    }
  }
  return refs;
}

const bibliografiaSchema = z
  .string()
  .transform(parseBibliografia)
  .refine((refs) => refs.length > 0, "informe ao menos uma referência");

const disciplinaSchema = z.object({
  ppcId: z.string().uuid("selecione o PPC"),
  componenteCurricular: z.string().trim().min(3, "informe o nome da disciplina"),
  periodo: z.string().trim().min(1, "informe o período"),
  unidadeAcademica: z.string().trim().min(2, "informe a unidade acadêmica"),
  grau: z.string().trim().min(2, "informe o grau"),
  natureza: z.enum(["Obrigatória", "Optativa"]),
  turno: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : null)),
  codigoSigaa: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : null)),
  chTeorica: z.coerce.number().nonnegative("CH teórica inválida"),
  chPratica: z.coerce.number().nonnegative("CH prática inválida"),
  preRequisito: z.string().trim().min(1, "informe o pré-requisito"),
  correquisito: z.string().trim().min(1, "informe o correquisito"),
  ementa: z.string().trim().min(1, "informe a ementa"),
  objetivos: z.string().trim(),
  bibliografiaBasica: bibliografiaSchema,
  bibliografiaComplementar: bibliografiaSchema,
}).refine((d) => d.chTeorica + d.chPratica > 0, {
  message: "informe a carga horária (teórica e/ou prática)",
  path: ["chTeorica"],
});

export type DisciplinaFormState = { error?: string } | undefined;

/** Lê os campos da disciplina do FormData (mesmos nomes no cadastro e edição). */
function lerCampos(formData: FormData) {
  return {
    ppcId: formData.get("ppcId"),
    componenteCurricular: formData.get("componenteCurricular"),
    periodo: formData.get("periodo"),
    unidadeAcademica: formData.get("unidadeAcademica"),
    grau: formData.get("grau"),
    natureza: formData.get("natureza"),
    turno: formData.get("turno"),
    codigoSigaa: formData.get("codigoSigaa"),
    chTeorica: formData.get("chTeorica"),
    chPratica: formData.get("chPratica"),
    preRequisito: formData.get("preRequisito"),
    correquisito: formData.get("correquisito"),
    ementa: formData.get("ementa"),
    objetivos: formData.get("objetivos"),
    bibliografiaBasica: formData.get("bibliografiaBasica"),
    bibliografiaComplementar: formData.get("bibliografiaComplementar"),
  };
}

/**
 * Deriva os campos "físicos" da CH: o banco guarda como número (igual à
 * importação do PPC). No formulário digita-se só a teórica e a prática; a
 * CH total é sempre a soma das duas.
 */
function normalizarCh(chTeorica: number, chPratica: number) {
  return {
    chTotal: chTeorica + chPratica,
    chTeorica,
    chPratica,
  };
}

export type PreviaPlanoResultado =
  | { pdf: string; nome: string }
  | { error: string };

/**
 * Prévia do plano de ensino da disciplina que está sendo cadastrada/editada
 * (sem gravar nada): monta o PDF com os valores atuais do formulário, no mesmo
 * template dos planos. Validação branda — o objetivo é enxergar o texto (p.ex.
 * a bibliografia) enquanto ele é escrito, então campos ainda vazios saem em
 * branco em vez de bloquear a prévia. O PDF volta em base64.
 */
export async function previsualizarPlanoDisciplina(
  formData: FormData,
): Promise<PreviaPlanoResultado> {
  const usuario = await exigirUsuario("coordenacao");

  const ppcId = String(formData.get("ppcId") ?? "");
  const [linha] = z.string().uuid().safeParse(ppcId).success
    ? await db
        .select({ ppc: tables.ppc, curso: tables.curso })
        .from(tables.ppc)
        .innerJoin(tables.curso, eq(tables.ppc.cursoId, tables.curso.id))
        .where(eq(tables.ppc.id, ppcId))
    : [];
  if (!linha) return { error: "Selecione o PPC para pré-visualizar." };
  if (!podeEditarCurso(usuario, linha.curso.id)) {
    return { error: "ação restrita à coordenação deste curso" };
  }

  const texto = (nome: string) => String(formData.get(nome) ?? "").trim();
  const numero = (nome: string) => {
    const n = Number(formData.get(nome));
    return Number.isFinite(n) && n > 0 ? n : 0;
  };
  const chTeorica = numero("chTeorica");
  const chPratica = numero("chPratica");
  const agora = new Date();

  const dados: DadosPlano = {
    curso: {
      nome: linha.curso.nome,
      nomeCoordenadoria: linha.curso.nomeCoordenadoria,
      nomeCoordenador: linha.curso.nomeCoordenador,
    },
    disciplina: texto("componenteCurricular"),
    periodo: periodoDaDisciplina(texto("natureza"), texto("periodo")),
    curriculo: String(linha.ppc.ano),
    unidadeAcademica: texto("unidadeAcademica"),
    grau: texto("grau"),
    preRequisito: texto("preRequisito") || "não há",
    correquisito: texto("correquisito") || "não há",
    chTotal: chTeorica + chPratica,
    chTeorica,
    chPratica,
    ementa: texto("ementa"),
    objetivos: texto("objetivos"),
    bibliografiaBasica: parseBibliografia(texto("bibliografiaBasica")),
    bibliografiaComplementar: parseBibliografia(
      texto("bibliografiaComplementar"),
    ),
    // Preenchidos pelo docente depois; a prévia mostra só a parte do PPC.
    conteudoProgramatico: "",
    metodologiaEnsino: "",
    controleFreqAvaliacao: "",
    docentes: [],
    ano: agora.getFullYear(),
    semestre: agora.getMonth() < 6 ? 1 : 2,
  };

  try {
    const pdf = await renderizarPdf(dados, { preliminar: true });
    return {
      pdf: pdf.toString("base64"),
      nome: `Prévia - ${dados.disciplina || "Nova disciplina"}.pdf`,
    };
  } catch {
    return { error: "Não foi possível gerar a prévia agora. Tente de novo." };
  }
}

/**
 * Cadastra manualmente uma disciplina (campos "fixos" do PPC preenchidos à mão).
 * Uso principal: incluir uma optativa que não veio na importação do ementário.
 * `curriculo` é derivado do ano do PPC selecionado; `revisado` já entra `true`
 * (entrada humana direta — não há extração de PDF a conferir).
 */
export async function criarDisciplina(
  _prev: DisciplinaFormState,
  formData: FormData,
): Promise<DisciplinaFormState> {
  const usuario = await exigirUsuario("coordenacao");
  const parsed = disciplinaSchema.safeParse(lerCampos(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const [ppcRow] = await db
    .select({ ano: tables.ppc.ano, cursoId: tables.ppc.cursoId })
    .from(tables.ppc)
    .where(eq(tables.ppc.id, parsed.data.ppcId));
  if (!ppcRow) return { error: "PPC não encontrado" };
  if (!podeEditarCurso(usuario, ppcRow.cursoId)) {
    return { error: "ação restrita à coordenação deste curso" };
  }

  const { chTeorica, chPratica, ...rest } = parsed.data;

  let novaId: string;
  try {
    const [row] = await db
      .insert(tables.disciplina)
      .values({
        ...rest,
        periodo: periodoDaDisciplina(rest.natureza, rest.periodo),
        ...normalizarCh(chTeorica, chPratica),
        curriculo: String(ppcRow.ano),
        paginaPpc: null,
        revisado: true,
      })
      .returning({ id: tables.disciplina.id });
    novaId = row.id;
  } catch (e) {
    if (isUniqueViolation(e))
      return { error: "já existe uma disciplina com esse nome neste PPC" };
    throw e;
  }

  await reconciliarEquivalentes(
    db,
    novaId,
    await filtrarEquivalentesDoCurso(ppcRow.cursoId, lerEquivalentes(formData)),
  );

  await registrarEvento({
    acao: "disciplina.criada",
    entidade: "disciplina",
    entidadeId: novaId,
    cursoId: ppcRow.cursoId,
    ator: usuario.nome,
    descricao: `Disciplina cadastrada: "${rest.componenteCurricular}" (PPC ${ppcRow.ano})`,
    dados: { componenteCurricular: rest.componenteCurricular, curriculo: String(ppcRow.ano) },
  });

  revalidatePath("/disciplinas");
  redirect(`/disciplinas/${novaId}`);
}

/**
 * Edita os campos fixos de uma disciplina já cadastrada. Preserva `revisado` e
 * `paginaPpc` (não fazem parte do formulário). `curriculo` continua derivado do
 * PPC selecionado, permitindo mover a disciplina de currículo se preciso.
 * `redirectTo` define a tela de retorno após salvar (detalhe ou conferência).
 */
export async function atualizarDisciplina(
  disciplinaId: string,
  redirectTo: string,
  _prev: DisciplinaFormState,
  formData: FormData,
): Promise<DisciplinaFormState> {
  const cursoAtual = await cursoDaDisciplina(disciplinaId);
  const usuario = await exigirEdicaoCurso(cursoAtual);
  const parsed = disciplinaSchema.safeParse(lerCampos(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const [ppcRow] = await db
    .select({ ano: tables.ppc.ano, cursoId: tables.ppc.cursoId })
    .from(tables.ppc)
    .where(eq(tables.ppc.id, parsed.data.ppcId));
  if (!ppcRow) return { error: "PPC não encontrado" };
  // O PPC de destino também precisa ser do mesmo curso (mover a disciplina
  // de currículo é permitido; de curso, não).
  if (ppcRow.cursoId !== cursoAtual) {
    return { error: "o PPC selecionado é de outro curso" };
  }

  const { chTeorica, chPratica, ...rest } = parsed.data;

  let atualizada: { id: string } | undefined;
  try {
    [atualizada] = await db
      .update(tables.disciplina)
      .set({
        ...rest,
        periodo: periodoDaDisciplina(rest.natureza, rest.periodo),
        ...normalizarCh(chTeorica, chPratica),
        curriculo: String(ppcRow.ano),
      })
      .where(eq(tables.disciplina.id, disciplinaId))
      .returning({ id: tables.disciplina.id });
  } catch (e) {
    if (isUniqueViolation(e))
      return { error: "já existe uma disciplina com esse nome neste PPC" };
    throw e;
  }
  if (!atualizada) return { error: "disciplina não encontrada" };

  await reconciliarEquivalentes(
    db,
    disciplinaId,
    await filtrarEquivalentesDoCurso(cursoAtual, lerEquivalentes(formData)),
  );

  await registrarEvento({
    acao: "disciplina.atualizada",
    entidade: "disciplina",
    entidadeId: disciplinaId,
    cursoId: cursoAtual,
    ator: usuario.nome,
    descricao: `Disciplina atualizada: "${rest.componenteCurricular}" (PPC ${ppcRow.ano})`,
    dados: { componenteCurricular: rest.componenteCurricular, curriculo: String(ppcRow.ano) },
  });

  revalidatePath("/disciplinas");
  revalidatePath(`/disciplinas/${disciplinaId}`);
  revalidatePath(`/disciplinas/${disciplinaId}/conferir`);
  // "Salvar" do aviso de saída: segue para o destino pedido (só caminho local).
  const voltar = formData.get("_voltar");
  if (typeof voltar === "string" && /^\/(?![/\\])/.test(voltar)) redirect(voltar);
  redirect(redirectTo);
}

export type ExcluirState = { error?: string } | undefined;

/**
 * Exclui uma disciplina. Falha (sem apagar nada) se houver ofertas vinculadas —
 * a FK `oferta.disciplinaId` não é `cascade`, então devolvemos uma mensagem em
 * vez de deixar o erro do banco estourar.
 */
export async function excluirDisciplina(
  disciplinaId: string,
  _prev: ExcluirState,
  _formData: FormData,
): Promise<ExcluirState> {
  const [disc] = await db
    .select({
      nome: tables.disciplina.componenteCurricular,
      periodo: tables.disciplina.periodo,
    })
    .from(tables.disciplina)
    .where(eq(tables.disciplina.id, disciplinaId));
  if (!disc) return { error: "disciplina não encontrada" };
  const cursoId = await cursoDaDisciplina(disciplinaId);
  const usuario = await exigirUsuario("coordenacao");
  if (!podeApagarDisciplinas(usuario, cursoId)) {
    return {
      error: "ação restrita à SIGRA, à coordenação do curso ou ao admin",
    };
  }
  if (apagaApenasOptativas(usuario) && !ehDisciplinaOptativa(disc.periodo)) {
    return { error: "somente disciplinas optativas podem ser apagadas" };
  }

  try {
    await db
      .delete(tables.disciplina)
      .where(eq(tables.disciplina.id, disciplinaId));
  } catch (e) {
    if (isForeignKeyViolation(e))
      return {
        error: "não é possível excluir: há ofertas vinculadas a esta disciplina",
      };
    throw e;
  }

  await registrarEvento({
    acao: "disciplina.removida",
    entidade: "disciplina",
    entidadeId: disciplinaId,
    cursoId,
    ator: usuario.nome,
    descricao: `Disciplina removida: "${disc.nome}"`,
    dados: { componenteCurricular: disc.nome },
  });

  revalidatePath("/disciplinas");
}
