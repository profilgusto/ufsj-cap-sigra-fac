-- Privacidade: recria a tabela `aluno` do zero, agora restrita a
-- nome/matrícula/email ("Lista de Email dos Alunos com Vínculo" do SIGAA).
-- DROP TABLE (e não DROP COLUMN) para eliminar fisicamente os dados
-- sensíveis importados da lista de contatos antiga (CPF, RG, nascimento,
-- telefones, cidade de origem).
DROP TABLE "aluno";--> statement-breakpoint
CREATE TABLE "aluno" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"matricula" text NOT NULL,
	"nome" text NOT NULL,
	"email" text,
	CONSTRAINT "aluno_matricula_unique" UNIQUE("matricula")
);
