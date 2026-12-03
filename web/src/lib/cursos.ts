import { and, desc, eq, isNotNull } from "drizzle-orm";
import { db, tables } from "@/db";
import { temAcessoTodosCursos, type UsuarioSessao } from "@/lib/auth";

export type Curso = typeof tables.curso.$inferSelect;

/** Nome curto para a topbar: "Engenharia Mecatrônica" → "Eng. Mecatrônica". */
export function nomeCursoAbreviado(nome: string): string {
  return nome.replace(/^Engenharia\s+/i, "Eng. ");
}

/**
 * Ordem única dos cursos em toda a UI. Feita em JS (pt-BR, sem diferenciar
 * caixa): a collation "C" do Postgres põe maiúsculas antes de minúsculas e
 * deixava "Engenharia Química" antes de "Engenharia da Computação e IA".
 */
export function ordenarCursos<T extends { nome: string }>(cursos: T[]): T[] {
  return [...cursos].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

/** Cursos ativos, ordenados por nome (ordem dos seletores da UI). */
export async function listarCursos(): Promise<Curso[]> {
  return ordenarCursos(
    await db.select().from(tables.curso).where(eq(tables.curso.ativo, true)),
  );
}

/** Todos os cursos, inclusive inativos (tela de administração). */
export async function listarTodosCursos(): Promise<Curso[]> {
  return ordenarCursos(await db.select().from(tables.curso));
}

export async function cursoPorSigla(sigla: string): Promise<Curso | null> {
  const [c] = await db
    .select()
    .from(tables.curso)
    .where(eq(tables.curso.sigla, sigla));
  return c ?? null;
}

export async function cursoPorId(id: string): Promise<Curso | null> {
  const [c] = await db
    .select()
    .from(tables.curso)
    .where(eq(tables.curso.id, id));
  return c ?? null;
}

/** Curso de uma disciplina (via ppc). Lança se a disciplina não existir. */
export async function cursoDaDisciplina(disciplinaId: string): Promise<string> {
  const [linha] = await db
    .select({ cursoId: tables.ppc.cursoId })
    .from(tables.disciplina)
    .innerJoin(tables.ppc, eq(tables.disciplina.ppcId, tables.ppc.id))
    .where(eq(tables.disciplina.id, disciplinaId));
  if (!linha) throw new Error("disciplina não encontrada");
  return linha.cursoId;
}

/** Curso de uma oferta (via semestre). Lança se a oferta não existir. */
export async function cursoDaOferta(ofertaId: string): Promise<string> {
  const [linha] = await db
    .select({ cursoId: tables.semestre.cursoId })
    .from(tables.oferta)
    .innerJoin(tables.semestre, eq(tables.oferta.semestreId, tables.semestre.id))
    .where(eq(tables.oferta.id, ofertaId));
  if (!linha) throw new Error("oferta não encontrada");
  return linha.cursoId;
}

/** Curso de uma solicitação (via semestre). Lança se não existir. */
export async function cursoDaSolicitacao(
  solicitacaoId: string,
): Promise<string> {
  const [linha] = await db
    .select({ cursoId: tables.semestre.cursoId })
    .from(tables.solicitacao)
    .innerJoin(
      tables.semestre,
      eq(tables.solicitacao.semestreId, tables.semestre.id),
    )
    .where(eq(tables.solicitacao.id, solicitacaoId));
  if (!linha) throw new Error("solicitação não encontrada");
  return linha.cursoId;
}

/**
 * Resolve o curso "ativo" de uma página com seletor `?curso=<sigla>`.
 *
 * - Coordenação e colegiado são presos ao próprio curso: `?curso=` é IGNORADO
 *   (é aqui que se impede de ler outro curso por URL). Com `restringir: false`
 *   (portal público, que é aberto a todos) essa trava não se aplica.
 * - Admin e SIGRA: parâmetro válido > primeiro por nome.
 */
export async function resolverCursoAtivo(
  cursoParam: string | undefined,
  usuario: UsuarioSessao | null,
  { restringir = true }: { restringir?: boolean } = {},
): Promise<Curso> {
  const cursos = await listarCursos();
  if (cursos.length === 0) throw new Error("nenhum curso cadastrado");
  if (restringir && usuario && !temAcessoTodosCursos(usuario)) {
    const proprio = cursos.find((c) => c.id === usuario.cursoId);
    // Sem curso válido (conta inconsistente ou curso inativo): não cai no
    // primeiro da lista, senão vazaria dados de outro curso.
    if (!proprio) throw new Error("usuário sem curso ativo vinculado");
    return proprio;
  }
  if (cursoParam) {
    const escolhido = cursos.find((c) => c.sigla === cursoParam);
    if (escolhido) return escolhido;
  }
  if (!restringir && usuario?.cursoId) {
    const proprio = cursos.find((c) => c.id === usuario.cursoId);
    if (proprio) return proprio;
  }
  return cursos[0];
}

/**
 * Mantém `curso.nomeCoordenador` (assinatura do PDF e coluna de /graduacao)
 * igual ao nome da coordenação do curso: o usuário ATIVO de papel coordenação
 * mais recentemente cadastrado. Sem nenhum, o campo fica vazio. Só grava quando
 * o valor muda, então é barato chamar após qualquer mudança de usuário.
 */
export async function sincronizarCoordenadores(): Promise<void> {
  const coordenadores = await db
    .select({ cursoId: tables.usuario.cursoId, nome: tables.usuario.nome })
    .from(tables.usuario)
    .where(
      and(
        eq(tables.usuario.papel, "coordenacao"),
        eq(tables.usuario.ativo, true),
        isNotNull(tables.usuario.cursoId),
      ),
    )
    .orderBy(desc(tables.usuario.criadoEm));
  const nomePorCurso = new Map<string, string>();
  for (const c of coordenadores) {
    if (c.cursoId && !nomePorCurso.has(c.cursoId)) {
      nomePorCurso.set(c.cursoId, c.nome);
    }
  }

  const cursos = await db
    .select({ id: tables.curso.id, nomeCoordenador: tables.curso.nomeCoordenador })
    .from(tables.curso);
  for (const c of cursos) {
    const novo = nomePorCurso.get(c.id) ?? null;
    if (novo !== c.nomeCoordenador) {
      await db
        .update(tables.curso)
        .set({ nomeCoordenador: novo })
        .where(eq(tables.curso.id, c.id));
    }
  }
}
