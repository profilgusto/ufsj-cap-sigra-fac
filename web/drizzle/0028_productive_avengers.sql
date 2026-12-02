ALTER TABLE "oferta" ADD COLUMN "reinicializado_em" timestamp with time zone;--> statement-breakpoint
-- Ofertas reinicializadas antes desta coluna existir ficariam com o histórico
-- antigo no PDF. O próprio log sabe quando cada reinicialização aconteceu:
-- carimba pela última delas — primeiro as individuais…
UPDATE "oferta" o
SET "reinicializado_em" = e."quando"
FROM (
  SELECT "entidade_id" AS "oferta_id", max("criado_em") AS "quando"
  FROM "log_atividade"
  WHERE "acao" = 'oferta.preenchimento_reiniciado' AND "entidade" = 'oferta'
  GROUP BY "entidade_id"
) e
WHERE o."id" = e."oferta_id";--> statement-breakpoint
-- …depois as em massa, que o log registra por semestre (GREATEST mantém a mais
-- recente das duas; ignora o NULL de quem só teve reinicialização em massa).
UPDATE "oferta" o
SET "reinicializado_em" = GREATEST(o."reinicializado_em", e."quando")
FROM (
  SELECT "entidade_id" AS "semestre_id", max("criado_em") AS "quando"
  FROM "log_atividade"
  WHERE "acao" = 'oferta.preenchimento_reiniciado' AND "entidade" = 'semestre'
  GROUP BY "entidade_id"
) e
WHERE o."semestre_id" = e."semestre_id";