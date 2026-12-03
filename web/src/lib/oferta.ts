import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { db, tables } from "@/db";
import type { StatusOferta } from "@/db/schema";
import { assinarTokenEdicao } from "@/lib/token";

/** Rótulo "disciplina" em ano/numero de uma oferta, para a auditoria. */
export async function rotuloOferta(ofertaId: string): Promise<string> {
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
  return info
    ? `"${info.disciplina}" em ${info.ano}/${info.numero}`
    : "oferta desconhecida";
}

/** Uma disciplina do docente na página de edição, com o link para editá-la. */
export type OfertaDoDocente = {
  ofertaId: string;
  disciplina: string;
  status: StatusOferta;
  /** Token do link mágico ativo mais recente daquela oferta. */
  token: string;
};

/**
 * Ofertas do docente no semestre informado — alimenta o seletor de disciplinas
 * da página de edição, para quem tem mais de um plano navegar entre eles sem
 * voltar ao email. Cada linha traz o token próprio do docente para aquela
 * oferta (o link é por professor).
 *
 * Só entram ofertas com link de edição ATIVO (não revogado, não expirado):
 * a navegação reaproveita o token já emitido, sem criar nenhum novo.
 */
export async function ofertasDoDocente(
  professorId: string,
  semestreId: string,
): Promise<OfertaDoDocente[]> {
  const linhas = await db
    .select({
      ofertaId: tables.oferta.id,
      disciplina: tables.disciplina.componenteCurricular,
      status: tables.oferta.status,
      ofertaIdToken: tables.tokenEdicao.ofertaId,
      jwtJti: tables.tokenEdicao.jwtJti,
      expiraEm: tables.tokenEdicao.expiraEm,
    })
    .from(tables.ofertaProfessor)
    .innerJoin(tables.oferta, eq(tables.ofertaProfessor.ofertaId, tables.oferta.id))
    .innerJoin(
      tables.disciplina,
      eq(tables.oferta.disciplinaId, tables.disciplina.id),
    )
    .innerJoin(
      tables.tokenEdicao,
      and(
        eq(tables.tokenEdicao.ofertaId, tables.oferta.id),
        eq(tables.tokenEdicao.professorId, professorId),
      ),
    )
    .where(
      and(
        eq(tables.ofertaProfessor.professorId, professorId),
        eq(tables.oferta.semestreId, semestreId),
        isNull(tables.tokenEdicao.revogadoEm),
        gt(tables.tokenEdicao.expiraEm, new Date()),
      ),
    )
    .orderBy(desc(tables.tokenEdicao.criadoEm));

  // Uma linha por oferta: a ordenação por emissão garante que a primeira
  // ocorrência é o token mais recente (o mesmo docente pode ter reemissões).
  const porOferta = new Map<string, OfertaDoDocente>();
  for (const l of linhas) {
    if (porOferta.has(l.ofertaId)) continue;
    porOferta.set(l.ofertaId, {
      ofertaId: l.ofertaId,
      disciplina: l.disciplina,
      status: l.status,
      token: await assinarTokenEdicao({
        ofertaId: l.ofertaIdToken,
        professorId,
        jwtJti: l.jwtJti,
        expiraEm: l.expiraEm,
      }),
    });
  }

  return [...porOferta.values()].sort((a, b) =>
    a.disciplina.localeCompare(b.disciplina, "pt-BR"),
  );
}
