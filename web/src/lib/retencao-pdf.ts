import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { asc, eq, isNull } from "drizzle-orm";
import { db, tables } from "@/db";
import { registrarEvento } from "@/lib/log";
import { s3, S3_BUCKET } from "@/lib/s3";

/** Tamanho de cada lote por execução; o restante fica para a próxima. */
const LOTE = 200;

/**
 * Política: o FAC não armazena PDFs gerados (preliminares ou validados); só os
 * assinados (`plano_assinado`, `plano_assinado_anterior`), que são permanentes.
 * Esta rotina limpa os resquícios da política antiga: apaga do Garage (S3) todo
 * arquivo ainda referenciado por `plano_pdf` e marca o registro como removido.
 * Nada mais grava em `plano_pdf`; o PDF é renderizado a cada pedido.
 *
 * Idempotente. O registro só é marcado como removido depois que o S3 confirma a
 * exclusão (apagar um objeto que já não existe também é sucesso); se o S3
 * falhar, a próxima execução tenta de novo. Devolve quantos foram removidos.
 */
export async function expirarPdfsAntigos(): Promise<number> {
  const vencidos = await db
    .select({
      id: tables.planoPdf.id,
      minioKey: tables.planoPdf.minioKey,
    })
    .from(tables.planoPdf)
    .where(isNull(tables.planoPdf.arquivoRemovidoEm))
    .orderBy(asc(tables.planoPdf.geradoEm))
    .limit(LOTE);

  let removidos = 0;
  for (const v of vencidos) {
    try {
      await s3.send(
        new DeleteObjectCommand({ Bucket: S3_BUCKET, Key: v.minioKey }),
      );
    } catch (erro) {
      console.error(`[retenção] falha ao apagar ${v.minioKey}:`, erro);
      continue;
    }
    await db
      .update(tables.planoPdf)
      .set({ arquivoRemovidoEm: new Date() })
      .where(eq(tables.planoPdf.id, v.id));
    removidos++;
  }

  if (removidos > 0) {
    await registrarEvento({
      acao: "plano.pdf_expirado",
      entidade: "oferta",
      ator: "sistema",
      descricao: `${removidos} PDF(s) gerado(s) legado(s) removido(s) do armazenamento (o FAC só guarda PDFs assinados; os demais são gerados na hora)`,
      dados: { removidos },
    });
  }
  return removidos;
}
