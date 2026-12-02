CREATE TABLE "solicitacao_cadastro" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"email" text NOT NULL,
	"curso_id" uuid,
	"status" text DEFAULT 'pendente' NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"decidido_em" timestamp with time zone,
	"decidido_por" text
);
--> statement-breakpoint
ALTER TABLE "solicitacao_cadastro" ADD CONSTRAINT "solicitacao_cadastro_curso_id_curso_id_fk" FOREIGN KEY ("curso_id") REFERENCES "public"."curso"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "solicitacao_cadastro_pendente_idx" ON "solicitacao_cadastro" USING btree ("email") WHERE "solicitacao_cadastro"."status" = 'pendente';