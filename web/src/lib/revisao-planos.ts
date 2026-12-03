import { and, desc, eq, inArray } from "drizzle-orm";
import { db, tables } from "@/db";
import { temAcessoTodosCursos, type UsuarioSessao } from "@/lib/auth";
import { semestreParam } from "@/lib/semestre";

/** Papéis que enxergam a análise de planos de ensino no /inicio. */
export function podeVerNotificacaoRevisao(u: UsuarioSessao): boolean {
  return (
    u.papel === "admin" || u.papel === "coordenacao" || u.papel === "colegiado"
  );
}

export type PlanosParaRevisar = {
  /** Planos à espera de revisão atribuídos ao usuário. */
  atribuidos: number;
  /** Todos os planos à espera de revisão no escopo do usuário. */
  total: number;
  /** Destino do link: curso/semestre do plano pendente mais recente. */
  href: string;
};

const BASE = "/revisar-planos-ensino";

/**
 * Planos à espera de revisão ("Plano submetido" e "Revisão submetida") em
 * QUALQUER semestre: do curso do usuário (coordenação e colegiado) ou de todos
 * os cursos (admin). O link aponta para o curso/semestre do pendente mais
 * recente, já que a página de revisão mostra um semestre por vez.
 */
export async function contarPlanosParaRevisar(
  usuario: UsuarioSessao,
): Promise<PlanosParaRevisar> {
  const vazio = { atribuidos: 0, total: 0, href: BASE };
  if (!podeVerNotificacaoRevisao(usuario)) return vazio;
  if (!temAcessoTodosCursos(usuario) && usuario.cursoId === null) return vazio;

  const pendentes = await db
    .select({
      id: tables.oferta.id,
      ano: tables.semestre.ano,
      numero: tables.semestre.numero,
      cursoSigla: tables.curso.sigla,
    })
    .from(tables.oferta)
    .innerJoin(tables.semestre, eq(tables.oferta.semestreId, tables.semestre.id))
    .innerJoin(tables.curso, eq(tables.semestre.cursoId, tables.curso.id))
    .where(
      and(
        eq(tables.oferta.status, "aguardando_revisao"),
        eq(tables.curso.ativo, true),
        temAcessoTodosCursos(usuario)
          ? undefined
          : eq(tables.semestre.cursoId, usuario.cursoId!),
      ),
    )
    .orderBy(desc(tables.semestre.ano), desc(tables.semestre.numero));
  if (pendentes.length === 0) return vazio;

  const meus = await db
    .select({ ofertaId: tables.ofertaRevisor.ofertaId })
    .from(tables.ofertaRevisor)
    .where(
      and(
        eq(tables.ofertaRevisor.usuarioId, usuario.id),
        inArray(
          tables.ofertaRevisor.ofertaId,
          pendentes.map((p) => p.id),
        ),
      ),
    );

  const alvo = pendentes[0];
  const params = new URLSearchParams({
    curso: alvo.cursoSigla,
    semestre: semestreParam(alvo),
  });
  return {
    atribuidos: meus.length,
    total: pendentes.length,
    href: `${BASE}?${params}`,
  };
}
