CREATE TABLE "disciplina" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ppc_id" uuid NOT NULL,
	"componente_curricular" text NOT NULL,
	"periodo" text NOT NULL,
	"curriculo" text NOT NULL,
	"unidade_academica" text NOT NULL,
	"grau" text NOT NULL,
	"natureza" text NOT NULL,
	"turno" text,
	"codigo_sigaa" text,
	"ch_total" text NOT NULL,
	"ch_teorica" text NOT NULL,
	"ch_pratica" text NOT NULL,
	"pre_requisito" text NOT NULL,
	"correquisito" text NOT NULL,
	"ementa" text NOT NULL,
	"objetivos" text NOT NULL,
	"bibliografia_basica" jsonb NOT NULL,
	"bibliografia_complementar" jsonb NOT NULL,
	"revisado" boolean DEFAULT false NOT NULL,
	CONSTRAINT "disciplina_ppc_id_componente_curricular_unique" UNIQUE("ppc_id","componente_curricular")
);
--> statement-breakpoint
CREATE TABLE "oferta" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"disciplina_id" uuid NOT NULL,
	"semestre_id" uuid NOT NULL,
	"conteudo_programatico" text,
	"metodologia_ensino" text,
	"controle_freq_avaliacao" text,
	"status" text DEFAULT 'nao_iniciado' NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "oferta_disciplina_id_semestre_id_unique" UNIQUE("disciplina_id","semestre_id")
);
--> statement-breakpoint
CREATE TABLE "oferta_professor" (
	"oferta_id" uuid NOT NULL,
	"professor_id" uuid NOT NULL,
	CONSTRAINT "oferta_professor_oferta_id_professor_id_pk" PRIMARY KEY("oferta_id","professor_id")
);
--> statement-breakpoint
CREATE TABLE "plano_pdf" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"oferta_id" uuid NOT NULL,
	"snapshot" jsonb NOT NULL,
	"minio_key" text NOT NULL,
	"gerado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ppc" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ano" integer NOT NULL,
	"rotulo" text NOT NULL,
	CONSTRAINT "ppc_ano_unique" UNIQUE("ano")
);
--> statement-breakpoint
CREATE TABLE "professor" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"departamento" text NOT NULL,
	"email" text NOT NULL,
	CONSTRAINT "professor_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "semestre" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ano" integer NOT NULL,
	"numero" integer NOT NULL,
	"ativo" boolean DEFAULT false NOT NULL,
	CONSTRAINT "semestre_ano_numero_unique" UNIQUE("ano","numero")
);
--> statement-breakpoint
CREATE TABLE "token_edicao" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"oferta_id" uuid NOT NULL,
	"jwt_jti" text NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"usado_em" timestamp with time zone,
	"revogado_em" timestamp with time zone,
	CONSTRAINT "token_edicao_jwt_jti_unique" UNIQUE("jwt_jti")
);
--> statement-breakpoint
ALTER TABLE "disciplina" ADD CONSTRAINT "disciplina_ppc_id_ppc_id_fk" FOREIGN KEY ("ppc_id") REFERENCES "public"."ppc"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oferta" ADD CONSTRAINT "oferta_disciplina_id_disciplina_id_fk" FOREIGN KEY ("disciplina_id") REFERENCES "public"."disciplina"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oferta" ADD CONSTRAINT "oferta_semestre_id_semestre_id_fk" FOREIGN KEY ("semestre_id") REFERENCES "public"."semestre"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oferta_professor" ADD CONSTRAINT "oferta_professor_oferta_id_oferta_id_fk" FOREIGN KEY ("oferta_id") REFERENCES "public"."oferta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oferta_professor" ADD CONSTRAINT "oferta_professor_professor_id_professor_id_fk" FOREIGN KEY ("professor_id") REFERENCES "public"."professor"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plano_pdf" ADD CONSTRAINT "plano_pdf_oferta_id_oferta_id_fk" FOREIGN KEY ("oferta_id") REFERENCES "public"."oferta"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "token_edicao" ADD CONSTRAINT "token_edicao_oferta_id_oferta_id_fk" FOREIGN KEY ("oferta_id") REFERENCES "public"."oferta"("id") ON DELETE cascade ON UPDATE no action;