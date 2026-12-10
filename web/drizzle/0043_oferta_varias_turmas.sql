ALTER TABLE "oferta" DROP CONSTRAINT "oferta_disciplina_id_semestre_id_unique";--> statement-breakpoint
ALTER TABLE "oferta" ADD COLUMN "criado_em" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
CREATE INDEX "oferta_disciplina_semestre_idx" ON "oferta" USING btree ("disciplina_id","semestre_id");