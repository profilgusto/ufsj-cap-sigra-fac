CREATE TABLE "curso" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"sigla" text NOT NULL,
	"nome_coordenadoria" text NOT NULL,
	"email_coordenacao" text,
	"nome_coordenador" text,
	"ativo" boolean DEFAULT true NOT NULL,
	CONSTRAINT "curso_sigla_unique" UNIQUE("sigla")
);
--> statement-breakpoint
-- Seed dos 6 cursos do CAP. Mecatrônica herda o branding que era hardcoded.
INSERT INTO "curso" ("nome", "sigla", "nome_coordenadoria", "email_coordenacao") VALUES
	('Engenharia Mecatrônica', 'mecatronica', 'COORDENADORIA DO CURSO DE ENGENHARIA MECATRÔNICA', 'cemec@ufsj.edu.br'),
	('Engenharia Civil', 'civil', 'COORDENADORIA DO CURSO DE ENGENHARIA CIVIL', NULL),
	('Engenharia Química', 'quimica', 'COORDENADORIA DO CURSO DE ENGENHARIA QUÍMICA', NULL),
	('Engenharia de Bioprocessos', 'bioprocessos', 'COORDENADORIA DO CURSO DE ENGENHARIA DE BIOPROCESSOS', NULL),
	('Engenharia de Telecomunicações', 'telecom', 'COORDENADORIA DO CURSO DE ENGENHARIA DE TELECOMUNICAÇÕES', NULL),
	('Engenharia da Computação e IA', 'computacao', 'COORDENADORIA DO CURSO DE ENGENHARIA DA COMPUTAÇÃO E IA', NULL);
--> statement-breakpoint
ALTER TABLE "usuario" ALTER COLUMN "papel" SET DEFAULT 'visualizacao';--> statement-breakpoint
-- Renomeia o papel "colaboracao" (agora somente-leitura) para "visualizacao".
UPDATE "usuario" SET "papel" = 'visualizacao' WHERE "papel" = 'colaboracao';--> statement-breakpoint
-- curso_id NOT NULL em tabelas populadas: adiciona nullable, faz o backfill
-- (todo dado pré-existente é da Mecatrônica) e só então trava.
ALTER TABLE "aluno" ADD COLUMN "curso_id" uuid;--> statement-breakpoint
ALTER TABLE "ppc" ADD COLUMN "curso_id" uuid;--> statement-breakpoint
ALTER TABLE "semestre" ADD COLUMN "curso_id" uuid;--> statement-breakpoint
ALTER TABLE "log_atividade" ADD COLUMN "curso_id" uuid;--> statement-breakpoint
ALTER TABLE "usuario" ADD COLUMN "curso_id" uuid;--> statement-breakpoint
UPDATE "aluno" SET "curso_id" = (SELECT "id" FROM "curso" WHERE "sigla" = 'mecatronica');--> statement-breakpoint
UPDATE "ppc" SET "curso_id" = (SELECT "id" FROM "curso" WHERE "sigla" = 'mecatronica');--> statement-breakpoint
UPDATE "semestre" SET "curso_id" = (SELECT "id" FROM "curso" WHERE "sigla" = 'mecatronica');--> statement-breakpoint
UPDATE "log_atividade" SET "curso_id" = (SELECT "id" FROM "curso" WHERE "sigla" = 'mecatronica');--> statement-breakpoint
-- Coordenações existentes passam a ser da Mecatrônica (NULL seria SIGRA).
UPDATE "usuario" SET "curso_id" = (SELECT "id" FROM "curso" WHERE "sigla" = 'mecatronica') WHERE "papel" = 'coordenacao';--> statement-breakpoint
ALTER TABLE "aluno" ALTER COLUMN "curso_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "ppc" ALTER COLUMN "curso_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "semestre" ALTER COLUMN "curso_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "ppc" ADD COLUMN "vigente_de" integer;--> statement-breakpoint
ALTER TABLE "ppc" ADD COLUMN "vigente_ate" integer;--> statement-breakpoint
-- Regra de vigência que era hardcoded (só existem PPCs da Mecatrônica hoje):
-- PPC 2023 rege os períodos 1–8; PPC 2010, os períodos 9–10.
UPDATE "ppc" SET "vigente_de" = 1, "vigente_ate" = 8 WHERE "ano" = 2023;--> statement-breakpoint
UPDATE "ppc" SET "vigente_de" = 9, "vigente_ate" = 10 WHERE "ano" = 2010;--> statement-breakpoint
ALTER TABLE "ppc" DROP CONSTRAINT "ppc_ano_unique";--> statement-breakpoint
ALTER TABLE "semestre" DROP CONSTRAINT "semestre_ano_numero_unique";--> statement-breakpoint
ALTER TABLE "aluno" ADD CONSTRAINT "aluno_curso_id_curso_id_fk" FOREIGN KEY ("curso_id") REFERENCES "public"."curso"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ppc" ADD CONSTRAINT "ppc_curso_id_curso_id_fk" FOREIGN KEY ("curso_id") REFERENCES "public"."curso"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "semestre" ADD CONSTRAINT "semestre_curso_id_curso_id_fk" FOREIGN KEY ("curso_id") REFERENCES "public"."curso"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usuario" ADD CONSTRAINT "usuario_curso_id_curso_id_fk" FOREIGN KEY ("curso_id") REFERENCES "public"."curso"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "semestre_ativo_por_curso" ON "semestre" USING btree ("curso_id") WHERE ativo;--> statement-breakpoint
ALTER TABLE "ppc" ADD CONSTRAINT "ppc_curso_id_ano_unique" UNIQUE("curso_id","ano");--> statement-breakpoint
ALTER TABLE "semestre" ADD CONSTRAINT "semestre_curso_id_ano_numero_unique" UNIQUE("curso_id","ano","numero");
