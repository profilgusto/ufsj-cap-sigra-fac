ALTER TABLE "solicitacao" ALTER COLUMN "relato" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "solicitacao" ADD COLUMN "disciplinas_matricula" text;--> statement-breakpoint
ALTER TABLE "solicitacao" ADD COLUMN "disciplina_quebra" text;--> statement-breakpoint
ALTER TABLE "solicitacao" ADD COLUMN "optativa_nome" text;--> statement-breakpoint
ALTER TABLE "solicitacao" ADD COLUMN "optativa_codigo" text;