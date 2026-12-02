CREATE TABLE "disciplina_equivalencia" (
	"disciplina_a_id" uuid NOT NULL,
	"disciplina_b_id" uuid NOT NULL,
	CONSTRAINT "disciplina_equivalencia_disciplina_a_id_disciplina_b_id_pk" PRIMARY KEY("disciplina_a_id","disciplina_b_id")
);
--> statement-breakpoint
ALTER TABLE "disciplina_equivalencia" ADD CONSTRAINT "disciplina_equivalencia_disciplina_a_id_disciplina_id_fk" FOREIGN KEY ("disciplina_a_id") REFERENCES "public"."disciplina"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disciplina_equivalencia" ADD CONSTRAINT "disciplina_equivalencia_disciplina_b_id_disciplina_id_fk" FOREIGN KEY ("disciplina_b_id") REFERENCES "public"."disciplina"("id") ON DELETE cascade ON UPDATE no action;