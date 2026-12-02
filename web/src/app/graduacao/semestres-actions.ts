"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, tables } from "@/db";
import { registrarEvento } from "@/lib/log";
import { exigirUsuario } from "@/lib/auth";

const semestreSchema = z.object({
  cursoId: z.string().uuid(),
  ano: z.coerce.number().int().min(2010).max(2100),
  numero: z.coerce.number().int().min(1).max(2),
});

export async function criarSemestre(formData: FormData) {
  const parsed = semestreSchema.safeParse({
    cursoId: formData.get("cursoId"),
    ano: formData.get("ano"),
    numero: formData.get("numero"),
  });
  if (!parsed.success) return;
  const usuario = await exigirUsuario("admin");
  const [nova] = await db
    .insert(tables.semestre)
    .values(parsed.data)
    .onConflictDoNothing()
    .returning({ id: tables.semestre.id });
  if (nova) {
    await registrarEvento({
      acao: "semestre.criado",
      entidade: "semestre",
      entidadeId: nova.id,
      cursoId: parsed.data.cursoId,
      ator: usuario.nome,
      descricao: `Semestre criado: ${parsed.data.ano}/${parsed.data.numero}`,
      dados: { ano: parsed.data.ano, numero: parsed.data.numero },
    });
  }
  revalidatePath("/graduacao");
}

/** Ativa um semestre e desativa os demais DO MESMO CURSO (um corrente por curso). */
export async function ativarSemestre(id: string) {
  const [alvo] = await db
    .select({ cursoId: tables.semestre.cursoId })
    .from(tables.semestre)
    .where(eq(tables.semestre.id, id));
  if (!alvo) return;
  const usuario = await exigirUsuario("admin");
  const registrou = await db.transaction(async (tx) => {
    await tx
      .update(tables.semestre)
      .set({ ativo: false })
      .where(
        and(
          eq(tables.semestre.cursoId, alvo.cursoId),
          eq(tables.semestre.ativo, true),
        ),
      );
    const [ativado] = await tx
      .update(tables.semestre)
      .set({ ativo: true })
      .where(eq(tables.semestre.id, id))
      .returning({ ano: tables.semestre.ano, numero: tables.semestre.numero });
    if (!ativado) return false;
    await registrarEvento(
      {
        acao: "semestre.ativado",
        entidade: "semestre",
        entidadeId: id,
        cursoId: alvo.cursoId,
        ator: usuario.nome,
        descricao: `Semestre ativado: ${ativado.ano}/${ativado.numero}`,
        dados: { ano: ativado.ano, numero: ativado.numero },
      },
      tx,
    );
    return true;
  });
  if (!registrou) return;
  revalidatePath("/graduacao");
  revalidatePath("/ofertas");
}
