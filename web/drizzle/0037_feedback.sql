CREATE TABLE "feedback" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"mensagem" text NOT NULL,
	"status" text DEFAULT 'recebido' NOT NULL,
	"nota" text,
	"atualizado_em" timestamp with time zone,
	"usuario_id" uuid,
	"usuario_nome" text NOT NULL,
	"usuario_email" text NOT NULL,
	"usuario_papel" text NOT NULL,
	"curso_nome" text,
	"pagina" text NOT NULL,
	"contexto" jsonb
);
--> statement-breakpoint
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_usuario_id_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuario"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "feedback_criado_em_idx" ON "feedback" USING btree ("criado_em" DESC NULLS LAST);