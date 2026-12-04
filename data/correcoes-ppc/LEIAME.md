# Correções de extração dos PPCs

Resultado da auditoria dos PDFs em `web/public/ppcs-cursos-cap/` contra o banco
(dez/2026). Aplicadas por `web/scripts/corrigir-extracoes-ppc.ts` (idempotente;
`--dry` só relata). Cada arquivo é um array de operações:

- `curso` (sigla), `ano`, `disciplina` (nome atual no banco)
- `op`: `definir` (campo = `valor`; bibliografia = array de strings, reaproveitando
  a formatação dos itens que não mudaram) ou `substituir_texto` (`de` → `para`)
- `campo`: coluna da disciplina (`ch_total`, `bibliografia_basica`, …)
- `motivo`: onde está a evidência no PDF

Só entram erros certos; inconsistências do próprio PPC ficam de fora.
