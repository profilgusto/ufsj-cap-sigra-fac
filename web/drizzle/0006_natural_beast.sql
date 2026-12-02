CREATE TABLE "codigo_verificacao" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"codigo" text NOT NULL,
	"tentativas" integer DEFAULT 0 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"usado_em" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "solicitacao" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"semestre_id" uuid NOT NULL,
	"protocolo" text NOT NULL,
	"email" text NOT NULL,
	"nome_completo" text NOT NULL,
	"matricula" text NOT NULL,
	"tipo" text NOT NULL,
	"tipo_outro" text,
	"relato" text NOT NULL,
	"disciplinas_pretendidas" text,
	"status" text DEFAULT 'recebida' NOT NULL,
	"resposta" text,
	"respondida_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "solicitacao_protocolo_unique" UNIQUE("protocolo")
);
--> statement-breakpoint
CREATE TABLE "solicitacao_anexo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"solicitacao_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"nome_original" text NOT NULL,
	"content_type" text NOT NULL,
	"tamanho_bytes" integer NOT NULL,
	"minio_key" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "semestre" ADD COLUMN "inscricoes_abertas" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "solicitacao" ADD CONSTRAINT "solicitacao_semestre_id_semestre_id_fk" FOREIGN KEY ("semestre_id") REFERENCES "public"."semestre"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solicitacao_anexo" ADD CONSTRAINT "solicitacao_anexo_solicitacao_id_solicitacao_id_fk" FOREIGN KEY ("solicitacao_id") REFERENCES "public"."solicitacao"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "codigo_verificacao_email_idx" ON "codigo_verificacao" USING btree ("email");--> statement-breakpoint
CREATE INDEX "solicitacao_semestre_idx" ON "solicitacao" USING btree ("semestre_id");