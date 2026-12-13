import { NextResponse } from "next/server";
import { db, tables } from "@/db";

/** Rota SOMENTE DE DESENVOLVIMENTO: aponta o PDF (gerado na hora) da primeira oferta. */
export async function GET() {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const [oferta] = await db.select().from(tables.oferta).limit(1);
  if (!oferta) {
    return NextResponse.json({ error: "nenhuma oferta" }, { status: 400 });
  }
  return NextResponse.json({
    ofertaId: oferta.id,
    download: `/api/pdf/oferta/${oferta.id}`,
  });
}
