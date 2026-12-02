import { NextResponse } from "next/server";
import { db, tables } from "@/db";
import { gerarPdfOferta } from "@/lib/gerar-pdf";

/** Rota SOMENTE DE DESENVOLVIMENTO: gera o PDF da primeira oferta. */
export async function GET() {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const [oferta] = await db.select().from(tables.oferta).limit(1);
  if (!oferta) {
    return NextResponse.json({ error: "nenhuma oferta" }, { status: 400 });
  }
  const planoId = await gerarPdfOferta(oferta.id);
  return NextResponse.json({ planoId, download: `/api/pdf/${planoId}` });
}
