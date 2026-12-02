-- Reestruturação dos papéis: admin, sigra, coordenacao (presa a um curso),
-- colegiado (preso a um curso). "visualizacao" deixa de existir.

-- SIGRA passa a ser papel próprio (antes: coordenacao com curso_id NULL).
UPDATE "usuario" SET "papel" = 'sigra' WHERE "papel" = 'coordenacao' AND "curso_id" IS NULL;--> statement-breakpoint
UPDATE "solicitacao_cadastro" SET "papel" = 'sigra' WHERE "papel" = 'coordenacao' AND "curso_id" IS NULL;--> statement-breakpoint

-- Admin e SIGRA não têm curso fixo.
UPDATE "usuario" SET "curso_id" = NULL WHERE "papel" IN ('admin', 'sigra');--> statement-breakpoint

-- "visualizacao" some. Esses usuários não têm curso (obrigatório no colegiado),
-- então viram colegiado DESATIVADO: um admin define o curso e reativa.
UPDATE "usuario" SET "papel" = 'colegiado', "ativo" = false WHERE "papel" = 'visualizacao';--> statement-breakpoint

-- Colegiado sem curso (inconsistência antiga) também fica desativado.
UPDATE "usuario" SET "ativo" = false WHERE "papel" = 'colegiado' AND "curso_id" IS NULL;--> statement-breakpoint

ALTER TABLE "usuario" ALTER COLUMN "papel" SET DEFAULT 'colegiado';
