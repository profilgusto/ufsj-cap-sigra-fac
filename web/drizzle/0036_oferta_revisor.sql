CREATE TABLE "oferta_revisor" (
	"oferta_id" uuid NOT NULL,
	"usuario_id" uuid NOT NULL,
	"atribuido_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "oferta_revisor_oferta_id_usuario_id_pk" PRIMARY KEY("oferta_id","usuario_id")
);
--> statement-breakpoint
ALTER TABLE "oferta_revisor" ADD CONSTRAINT "oferta_revisor_oferta_id_oferta_id_fk" FOREIGN KEY ("oferta_id") REFERENCES "public"."oferta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oferta_revisor" ADD CONSTRAINT "oferta_revisor_usuario_id_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuario"("id") ON DELETE cascade ON UPDATE no action;