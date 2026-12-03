CREATE TABLE "plano_assinado_anterior" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"oferta_id" uuid NOT NULL,
	"nome_original" text NOT NULL,
	"tamanho_bytes" integer NOT NULL,
	"minio_key" text NOT NULL,
	"enviado_por" text NOT NULL,
	"enviado_em" timestamp with time zone NOT NULL,
	"substituido_em" timestamp with time zone DEFAULT now() NOT NULL,
	"substituido_por" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "plano_assinado_anterior" ADD CONSTRAINT "plano_assinado_anterior_oferta_id_oferta_id_fk" FOREIGN KEY ("oferta_id") REFERENCES "public"."oferta"("id") ON DELETE cascade ON UPDATE no action;