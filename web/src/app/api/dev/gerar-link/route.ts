import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, tables } from "@/db";
import { criarTokenEdicao, urlEdicao } from "@/lib/token";
import { enviarLinkEdicao } from "@/lib/mailer";

/**
 * Rota SOMENTE DE DESENVOLVIMENTO: gera um link de edição para a primeira
 * oferta e dispara o email (Mailpit). Bloqueada em produção.
 */
export async function GET() {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const [oferta] = await db.select().from(tables.oferta).limit(1);
  if (!oferta) {
    return NextResponse.json({ error: "nenhuma oferta cadastrada" }, { status: 400 });
  }

  const [disciplina] = await db
    .select()
    .from(tables.disciplina)
    .where(eq(tables.disciplina.id, oferta.disciplinaId));

  const [docente] = await db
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
    .where(eq(tables.ofertaProfessor.ofertaId, oferta.id))
    .limit(1);
  if (!docente) {
    return NextResponse.json(
      { error: "oferta sem docente atribuído" },
      { status: 400 },
    );
  }

  const token = await criarTokenEdicao(oferta.id, docente.id);
  const url = urlEdicao(token);

  await enviarLinkEdicao({
    para: docente.email,
    nomeProfessor: docente.nome,
    semestre: "dev",
    disciplinas: [{ disciplina: disciplina.componenteCurricular, url }],
  });

  return NextResponse.json({ url });
}
