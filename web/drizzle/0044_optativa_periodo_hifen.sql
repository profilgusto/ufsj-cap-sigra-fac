-- Optativas não têm período: o campo passa a ser sempre "-" (antes havia "–",
-- "-" e "Optativa" misturados). Só a natureza "Optativa" é alterada; as
-- obrigatórias sem período numérico (ex.: Estágio) ficam como estão.
UPDATE "disciplina"
SET "periodo" = '-'
WHERE "natureza" = 'Optativa' AND "periodo" <> '-';
