# FAC — Ferramentas de Apoio à Coordenação (UFSJ · Eng. Mecatrônica)

Aplicação web de apoio à coordenação do curso de Engenharia Mecatrônica da UFSJ,
incluindo a confecção semestral dos planos de ensino das disciplinas de graduação.
Ver `docs/ARQUITETURA.md`.

## Estrutura

```
web/          Next.js (UI + API) — Tailwind com paleta UFSJ, Drizzle ORM
pdf-worker/   Serviço dedicado de geração de PDF (Playwright/Chromium)
data/         JSONs dos dados fixos extraídos dos PPCs (2010 e 2023)
docs/         Documento de arquitetura
ops/          Backup/restore do banco+bucket (Garage)
```

## Desenvolvimento

```bash
cp .env.example .env          # defaults funcionam em dev, não precisa editar
docker compose up             # aplica docker-compose.yml + docker-compose.override.yml
```

| Serviço                | URL                     |
|------------------------|-------------------------|
| App (Next.js)          | http://localhost:3000   |
| API S3 (Garage)        | http://localhost:3900   |
| Mailpit (e-mails capturados, não enviados de verdade) | http://localhost:8025 |
| Postgres               | `localhost:5432` (`planos`/`planos`/`planos`) |

`docker compose up -d` sobe em background; `docker compose down` derruba os
containers mantendo os dados (os volumes nomeados persistem).

### Banco de dados com dados reais

Por padrão o banco de dev sobe vazio (use `web/scripts/seed-contas-teste.ts` para
contas de teste). A sincronização com a produção é feita pelos mantenedores, com
scripts de operação em repositório privado — **contribuições não precisam de dados reais**.

### Migrations (Drizzle)

```bash
cd web
npm run db:generate           # gera SQL em web/drizzle/ a partir de src/db/schema.ts
npm run db:migrate            # aplica as migrations pendentes no banco (DATABASE_URL)
```

Os arquivos gerados em `web/drizzle/*.sql` são versionados — sempre commitá-los
junto com a mudança em `schema.ts` (é isso que o deploy em produção aplica).

## Dados fixos (PPCs)

Os campos fixos das disciplinas vivem em `data/ppc-*.json` (schema em
`web/src/lib/ppc-schema.ts`; bibliografias com segmentos bold/italic para
preservar a formatação do PPC).

```bash
cd web
# transcrição assistida: referências com **negrito**/*itálico* → segmentos
python3 scripts/md-segmentos.py <novas.json> ../data/ppc-2023.json
# valida com Zod e faz upsert no banco (reimportar zera o flag "revisado")
npm run import:ppc -- ../data/ppc-2023.json
```

Depois de importar, use a tela **/disciplinas** para conferir cada disciplina
contra o PPC e marcá-la como revisada.

## Produção

O deploy da instância oficial (servidor, proxy reverso, backups e segredos) é
mantido em repositório privado dos mantenedores. Para subir sua própria instância,
atrás de um reverse proxy com TLS:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

Requer `.env` com senhas reais (ver `.env.example`) e SMTP institucional. Gere
valores próprios para **todos** os segredos (`JWT_SECRET`, `POSTGRES_PASSWORD`,
`S3_*`, `GARAGE_*`): os defaults do compose e do `.env.example` servem só para dev.

**Migrations:** ao mudar `schema.ts`, gere (`npm run db:generate`) e commite o SQL
em `web/drizzle/` junto — é ele que é aplicado no deploy.
