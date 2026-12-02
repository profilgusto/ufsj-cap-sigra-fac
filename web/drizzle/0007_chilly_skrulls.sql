CREATE TABLE "aluno" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"matricula" text NOT NULL,
	"nome" text NOT NULL,
	"ano_ingresso" integer NOT NULL,
	"data_nascimento" date,
	"cpf" text,
	"rg" text,
	"cidade_origem" text,
	"telefone_fixo" text,
	"telefone_celular" text,
	"email" text,
	CONSTRAINT "aluno_matricula_unique" UNIQUE("matricula")
);
--> statement-breakpoint
CREATE INDEX "aluno_ano_ingresso_idx" ON "aluno" USING btree ("ano_ingresso");