ALTER TABLE "ppc" ADD COLUMN "arquivo_pdf" text;--> statement-breakpoint
-- Mecatrônica e Telecom: o PPC vigente é o de 2024 (ano do nome do arquivo
-- oficial), antes cadastrado como 2023.
UPDATE "ppc" p SET "ano" = 2024, "rotulo" = 'Estrutura Curricular 2024'
FROM "curso" c
WHERE p."curso_id" = c."id" AND c."sigla" IN ('mecatronica', 'telecom') AND p."ano" = 2023
  AND NOT EXISTS (SELECT 1 FROM "ppc" x WHERE x."curso_id" = p."curso_id" AND x."ano" = 2024);
--> statement-breakpoint
UPDATE "ppc" p SET "arquivo_pdf" = v."arquivo"
FROM "curso" c
JOIN (VALUES
  ('bioprocessos', 2018, 'ppcs-cursos-cap/bioprocessos/bio 2018.pdf'),
  ('bioprocessos', 2023, 'ppcs-cursos-cap/bioprocessos/bio 2023.pdf'),
  ('civil', 2018, 'ppcs-cursos-cap/civil/civil 2018.pdf'),
  ('civil', 2023, 'ppcs-cursos-cap/civil/civil 2023.pdf'),
  ('computacao', 2025, 'ppcs-cursos-cap/computacao/computacao 2025.pdf'),
  ('mecatronica', 2010, 'ppcs-cursos-cap/mecatronica/meca 2010.pdf'),
  ('mecatronica', 2024, 'ppcs-cursos-cap/mecatronica/meca 2024.pdf'),
  ('quimica', 2017, 'ppcs-cursos-cap/quimica/quimica 2017.pdf'),
  ('quimica', 2023, 'ppcs-cursos-cap/quimica/quimica 2023.pdf'),
  ('telecom', 2010, 'ppcs-cursos-cap/telecom/telecom 2010.pdf'),
  ('telecom', 2024, 'ppcs-cursos-cap/telecom/telecom 2024.pdf')
) AS v("sigla", "ano", "arquivo") ON v."sigla" = c."sigla"
WHERE p."curso_id" = c."id" AND p."ano" = v."ano";
