ALTER TABLE "oferta" ADD COLUMN "coletado_em" timestamp with time zone;
--> statement-breakpoint
-- Ofertas já coletadas antes desta coluna: a coleta foi a última escrita na
-- oferta, então `atualizado_em` é a melhor aproximação da data da coleta.
UPDATE "oferta" SET "coletado_em" = "atualizado_em" WHERE "status" = 'coletado_assinatura';
