-- Dados legados guardavam CH como texto ("60h", "72", e alguns "-"/"- h"
-- quando o PPC não discrimina teórica/prática). Extrai só os dígitos e vira
-- NULL quando não sobra nenhum, em vez de falhar o cast direto para integer.
-- DROP NOT NULL primeiro: o Postgres valida a constraint durante o próprio
-- SET DATA TYPE (antes do DROP NOT NULL rodar), e a conversão produz NULL
-- para os poucos registros sem discriminação teórica/prática.
ALTER TABLE "disciplina" ALTER COLUMN "ch_teorica" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "disciplina" ALTER COLUMN "ch_pratica" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "disciplina" ALTER COLUMN "ch_total" SET DATA TYPE integer USING NULLIF(regexp_replace("ch_total", '[^0-9]', '', 'g'), '')::integer;--> statement-breakpoint
ALTER TABLE "disciplina" ALTER COLUMN "ch_teorica" SET DATA TYPE integer USING NULLIF(regexp_replace("ch_teorica", '[^0-9]', '', 'g'), '')::integer;--> statement-breakpoint
ALTER TABLE "disciplina" ALTER COLUMN "ch_pratica" SET DATA TYPE integer USING NULLIF(regexp_replace("ch_pratica", '[^0-9]', '', 'g'), '')::integer;