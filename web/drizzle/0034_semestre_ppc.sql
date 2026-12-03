CREATE TABLE "semestre_ppc" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"semestre_id" uuid NOT NULL,
	"periodo" integer NOT NULL,
	"ppc_id" uuid NOT NULL,
	CONSTRAINT "semestre_ppc_semestre_id_periodo_unique" UNIQUE("semestre_id","periodo")
);
--> statement-breakpoint
ALTER TABLE "semestre_ppc" ADD CONSTRAINT "semestre_ppc_semestre_id_semestre_id_fk" FOREIGN KEY ("semestre_id") REFERENCES "public"."semestre"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "semestre_ppc" ADD CONSTRAINT "semestre_ppc_ppc_id_ppc_id_fk" FOREIGN KEY ("ppc_id") REFERENCES "public"."ppc"("id") ON DELETE no action ON UPDATE no action;