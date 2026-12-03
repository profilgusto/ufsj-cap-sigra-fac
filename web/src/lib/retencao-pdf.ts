import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { and, asc, eq, isNull, lt } from "drizzle-orm";
import { db, tables } from "@/db";
import { registrarEvento } from "@/lib/log";
import { s3, S3_BUCKET } from "@/lib/s3";

/** Os PDFs gerados (preliminares) ficam retidos por 1 ano. */
const RETENCAO_ANOS = 1;

/** Tamanho de cada lote por execução; o restante fica para a próxima. */
const LOTE = 200;

/**
 * Política de retenção dos PDFs GERADOS (`plano_pdf`): o arquivo no Garage (S3)
 * é apagado 1 ano depois de gerado. O registro e o snapshot permanecem — os
 * campos continuam no histórico e o PDF pode ser gerado de novo a qualquer
 * momento (`garantirPdfOferta`).
 *
 * Os planos ASSINADOS (`plano_assinado` e `plano_assinado_anterior`) não entram
 * aqui: são permanentes.
 *
 * Idempotente. O registro só é marcado como removido depois que o S3 confirma a
 * exclusão (apagar um objeto que já não existe também é sucesso); se o S3
 * falhar, o registro continua elegível e a próxima execução tenta de novo.
 * Devolve quantos arquivos foram removidos.
 */
export async function expirarPdfsAntigos(): Promise<number> {
  const corte = new Date();
  corte.setFullYear(corte.getFullYear() - RETENCAO_ANOS);

  const vencidos = await db
    .select({
      id: tables.planoPdf.id,
      minioKey: tables.planoPdf.minioKey,
    })
    .from(tables.planoPdf)
    .where(
      and(
        isNull(tables.planoPdf.arquivoRemovidoEm),
        lt(tables.planoPdf.geradoEm, corte),
      ),
    )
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
      descricao: `${removidos} PDF(s) gerado(s) há mais de ${RETENCAO_ANOS} ano removido(s) do armazenamento (snapshot preservado; podem ser gerados de novo)`,
      dados: { removidos, geradosAntesDe: corte.toISOString() },
    });
  }
  return removidos;
}
