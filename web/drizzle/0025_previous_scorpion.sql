ALTER TABLE "oferta" ALTER COLUMN "status" SET DEFAULT 'aguardando_link';--> statement-breakpoint
ALTER TABLE "oferta" ADD COLUMN "link_enviado_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "oferta" ADD COLUMN "link_aberto_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "oferta" ADD COLUMN "rascunho_salvo_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "oferta" ADD COLUMN "submetido_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "oferta" ADD COLUMN "revisao_atualizada_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "oferta" ADD COLUMN "parecer_revisao" text;--> statement-breakpoint
-- Backfill dos carimbos de envio/abertura a partir dos tokens ativos (não
-- revogados, não expirados) — mesmo critério da antiga derivação de status.
UPDATE "oferta" AS o SET
  "link_enviado_em" = t.enviado,
  "link_aberto_em" = t.aberto
FROM (
  SELECT "oferta_id",
         max("criado_em") AS enviado,
         min("usado_em") AS aberto
  FROM "token_edicao"
  WHERE "revogado_em" IS NULL AND "expira_em" > now()
  GROUP BY "oferta_id"
) AS t
WHERE o."id" = t."oferta_id";--> statement-breakpoint
-- Carimbos legados aproximados a partir de `atualizado_em`.
UPDATE "oferta" SET "rascunho_salvo_em" = "atualizado_em" WHERE "status" = 'em_edicao';--> statement-breakpoint
UPDATE "oferta" SET "submetido_em" = "atualizado_em" WHERE "status" = 'enviado';--> statement-breakpoint
UPDATE "oferta" SET "revisao_atualizada_em" = "atualizado_em" WHERE "status" = 'pdf_gerado';--> statement-breakpoint
-- Remapeia os status legados para a nova máquina de estados de 7 etapas.
UPDATE "oferta" SET "status" = CASE
  WHEN "status" = 'em_edicao' THEN 'em_preenchimento'
  WHEN "status" = 'enviado' THEN 'aguardando_revisao'
  WHEN "status" = 'pdf_gerado' THEN 'finalizado'
  WHEN "status" = 'nao_iniciado' AND "link_aberto_em" IS NOT NULL THEN 'link_aberto'
  WHEN "status" = 'nao_iniciado' AND "link_enviado_em" IS NOT NULL THEN 'link_enviado'
  WHEN "status" = 'nao_iniciado' THEN 'aguardando_link'
  ELSE "status"
END;