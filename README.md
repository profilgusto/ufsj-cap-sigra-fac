# FAC — Ferramentas de Apoio à Coordenação

Aplicação web de apoio às coordenações de curso da **UFSJ · Campus Alto Paraopeba (CAP)**,
mantida em conjunto com a SIGRA. Hoje ela cobre:

- **Planos de ensino**: dados fixos das disciplinas extraídos dos PPCs, envio de link
  de edição aos professores a cada semestre e geração do PDF no template oficial.
- **Ofertas e semestres**, cadastro de professores, inscrições periódicas e
  solicitações dos discentes.
- **Alunos**: importação e consulta de dados discentes e históricos.
- Uma área pública com informações dos cursos e uma área restrita às coordenações.

Quer ajudar? Contribuições são muito bem-vindas — veja [Como contribuir](#como-contribuir).

> A arquitetura completa (modelo de dados, fluxos e telas) está em
> [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md).

---

## Sumário

- [Stack](#stack)
- [Estrutura do repositório](#estrutura-do-repositório)
- [Rodando em desenvolvimento](#rodando-em-desenvolvimento)
- [Fluxo de trabalho no dia a dia](#fluxo-de-trabalho-no-dia-a-dia)
- [Como contribuir](#como-contribuir)
- [Banco de dados e migrations](#banco-de-dados-e-migrations)
- [Dados fixos dos PPCs](#dados-fixos-dos-ppcs)
- [Produção](#produção)
- [Problemas comuns](#problemas-comuns)

## Stack

| Parte | Tecnologia |
|-------|------------|
| App (UI + API) | Next.js 16 (App Router), React 19, TypeScript |
| Estilo | Tailwind CSS 4 com a paleta UFSJ |
| Banco | PostgreSQL + Drizzle ORM |
| Armazenamento de arquivos | Garage (compatível com S3) |
| PDFs | Serviço `pdf-worker` (Playwright/Chromium) |
| E-mail em dev | Mailpit (captura tudo, não envia de verdade) |
| Orquestração | Docker Compose |

## Estrutura do repositório

```
web/          Next.js (UI + API), schema do banco, migrations e scripts
  src/app/      rotas e telas (uma pasta por seção)
  src/components/ componentes compartilhados
  src/lib/      regras de negócio e utilitários (auth, e-mail, PDF, S3…)
  src/db/       schema Drizzle (schema.ts)
  drizzle/      migrations SQL (versionadas)
  scripts/      scripts de apoio (criar admin, importar PPC, seeds…)
pdf-worker/   Serviço de geração de PDF
data/         JSONs com os dados fixos extraídos dos PPCs
docs/         Documentação de arquitetura
ops/          Backup/restore do banco e do bucket
```

## Rodando em desenvolvimento

### Pré-requisitos

- [Git](https://git-scm.com/)
- [Docker](https://docs.docker.com/get-docker/) com o plugin Compose (`docker compose`)
- [Node.js](https://nodejs.org/) 22 ou superior — só é necessário no host para rodar
  migrations e scripts (a aplicação em si roda dentro do Docker)

### Passo a passo

```bash
# 1. Baixe o código (ou faça um fork antes, se for contribuir — veja abaixo)
git clone https://github.com/profilgusto/ufsj-cap-sigra-fac.git
cd ufsj-cap-sigra-fac

# 2. Crie o arquivo de ambiente. Em dev os valores padrão já funcionam.
cp .env.example .env

# 3. Suba tudo (app, banco, armazenamento, pdf-worker e mailpit)
docker compose up --build
```

O `docker compose up` aplica automaticamente o `docker-compose.override.yml`, que
configura o modo de desenvolvimento (hot-reload). Na primeira vez o build demora.

Com tudo no ar, em **outro terminal**, prepare o banco:

```bash
cd web
npm install                    # dependências no host (para os scripts abaixo)
npm run db:migrate             # cria as tabelas e os cursos iniciais
node scripts/seed-contas-teste.ts   # cria contas de teste (uma por papel e por curso)
```

Pronto: abra <http://localhost:3000> e entre com uma conta de teste.

| Conta | Papel |
|-------|-------|
| `admin@teste.local` | Admin: tudo, em todos os cursos; gerencia usuários e vê o log de atividades |
| `sigra@teste.local` | SIGRA: como a coordenação, porém em todos os cursos |
| `coord.mecatronica@teste.local` | Coordenação do curso: lê e edita Dados e Ferramentas só do próprio curso, sem seletor de curso (há uma por curso: `coord.<sigla>@teste.local`) |
| `colegiado.mecatronica@teste.local` | Colegiado do curso: só lê os cards de Dados do próprio curso, sem ferramentas (há um por curso: `colegiado.<sigla>@teste.local`) |

A senha de todas é `teste1234`. Essas contas existem **só em dev**.

Se preferir um administrador próprio:

```bash
npm run criar:admin -- "Seu Nome" voce@exemplo.com suasenha123
```

### Serviços disponíveis

| Serviço | URL |
|---------|-----|
| App (Next.js) | <http://localhost:3000> |
| Mailpit (e-mails capturados) | <http://localhost:8025> |
| API S3 (Garage) | <http://localhost:3900> |
| pdf-worker | <http://localhost:4000> |
| Postgres | `localhost:5432` (usuário/senha/banco: `planos`) |

### Dados de exemplo (opcional)

O banco de dev começa vazio. Para ter disciplinas para testar, importe um dos PPCs
versionados em `data/`:

```bash
cd web
npm run import:ppc -- --curso mecatronica ../data/ppc-2023.json
npm run seed:equivalencias     # equivalências entre os PPCs 2010 e 2023 (importe ambos antes)
```

As siglas de curso válidas são `mecatronica`, `civil`, `quimica`, `bioprocessos`,
`telecom` e `computacao`. **Contribuições não precisam de dados reais** de alunos
ou professores — nunca inclua dados pessoais em commits, issues ou pull requests.

## Fluxo de trabalho no dia a dia

```bash
docker compose up -d           # sobe em segundo plano
docker compose logs -f web     # acompanha os logs da aplicação
docker compose down            # derruba os containers (os dados persistem nos volumes)
docker compose down -v         # derruba E apaga os volumes (banco e bucket zerados)
```

O código de `web/` é montado dentro do container, então as edições recarregam
sozinhas no navegador. Antes de abrir um PR, rode na pasta `web/`:

```bash
npm run lint                   # ESLint
npx tsc --noEmit               # checagem de tipos
npm run build                  # garante que o build de produção compila
```

> **Atenção:** esta versão do Next.js tem mudanças incompatíveis com versões
> anteriores. Em caso de dúvida sobre APIs e convenções, consulte a documentação
> que acompanha o pacote, em `web/node_modules/next/dist/docs/`, em vez de
> confiar em tutoriais antigos.

## Como contribuir

1. **Escolha o que fazer.** Procure uma [issue](https://github.com/profilgusto/ufsj-cap-sigra-fac/issues)
   aberta ou abra uma nova descrevendo a ideia. Para mudanças grandes, combine
   a abordagem na issue antes de começar — isso evita retrabalho.
2. **Faça um fork** do repositório e clone o seu fork.
3. **Crie uma branch** a partir da `main`, com um nome descritivo:
   ```bash
   git switch -c feat/filtro-de-ofertas      # ou fix/…, docs/…
   ```
4. **Implemente** e teste localmente (veja o fluxo acima). Prefira mudanças
   pequenas e focadas: um PR, um assunto.
5. **Se mexeu no banco**, gere e commite a migration (veja a próxima seção).
6. **Rode `lint`, `tsc` e `build`** antes de enviar.
7. **Faça commits claros**, em português, no imperativo
   (ex.: `Adiciona filtro por semestre na lista de ofertas`).
8. **Abra o Pull Request** contra a `main` do repositório original, explicando:
   - o que mudou e por quê;
   - como testar (passos ou contas de teste usadas);
   - capturas de tela, se houver mudança visual.

### Convenções do projeto

- Texto de interface, mensagens e comentários em **português do Brasil**.
- TypeScript estrito; evite `any`.
- Regras de negócio vão em `web/src/lib/`; componentes reutilizáveis em
  `web/src/components/`; rotas e telas em `web/src/app/`.
- Use a paleta UFSJ já definida no Tailwind em vez de cores avulsas.
- **Segredos e dados pessoais nunca entram no repositório.** O `.env` é ignorado
  pelo Git; só o `.env.example` é versionado.

## Banco de dados e migrations

O schema fica em `web/src/db/schema.ts`. Ao alterá-lo:

```bash
cd web
npm run db:generate            # gera o SQL em web/drizzle/
npm run db:migrate             # aplica no banco local
```

Os arquivos `web/drizzle/*.sql` gerados são **versionados**: commite-os junto com
a mudança em `schema.ts`, pois são eles que o deploy aplica em produção.
Não edite migrations já existentes; crie uma nova.

Os scripts de `web/scripts/` usam `DATABASE_URL` e, se ela não estiver definida,
assumem o Postgres local do compose (`postgres://planos:planos@localhost:5432/planos`).

## Dados fixos dos PPCs

Os campos fixos das disciplinas vivem em `data/ppc-*.json` (schema Zod em
`web/src/lib/ppc-schema.ts`; as bibliografias usam segmentos em negrito/itálico para
preservar a formatação do PPC).

```bash
cd web
# transcrição assistida: referências com **negrito**/*itálico* → segmentos
python3 scripts/md-segmentos.py <novas.json> ../data/ppc-2023.json
# valida com Zod e faz upsert no banco (reimportar zera o flag "revisado")
npm run import:ppc -- --curso mecatronica ../data/ppc-2023.json
```

Depois de importar, use a tela **/disciplinas** para conferir cada disciplina contra
o PPC e marcá-la como revisada.

## Produção

O deploy da instância oficial (servidor, proxy reverso, backups e segredos) é mantido
em repositório privado dos mantenedores. Para subir a sua própria instância, atrás de
um reverse proxy com TLS:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

Requer um `.env` com senhas reais (veja `.env.example`) e SMTP institucional. Gere
valores próprios para **todos** os segredos (`JWT_SECRET`, `POSTGRES_PASSWORD`,
`S3_*`, `GARAGE_*`): os padrões do compose e do `.env.example` servem só para dev.
O `docker-compose.prod.yml` exige essas variáveis (não sobe sem elas) e a aplicação
recusa iniciar em produção se `S3_*`/`POSTGRES_PASSWORD` ainda tiverem os valores padrão.

Atenção especial ao `JWT_SECRET`: ele assina os links de edição enviados aos
professores. Se for trocado, todos os links já enviados deixam de funcionar.

## Problemas comuns

- **Porta já em uso (3000, 5432, 3900…)** — pare o serviço que a ocupa ou ajuste o
  mapeamento de portas no `docker-compose.override.yml`.
- **Mudanças no código não recarregam** — o compose já ativa `WATCHPACK_POLLING`;
  confirme que o container `web` está de pé com `docker compose ps`.
- **`relation … does not exist`** — faltou aplicar as migrations: `npm run db:migrate`
  dentro de `web/`.
- **Quero zerar tudo** — `docker compose down -v` e repita o passo a passo.
- **E-mails não chegam** — em dev eles nunca saem da máquina; veja-os no Mailpit
  em <http://localhost:8025>.

## Licença

Este repositório ainda não define uma licença. Antes de reutilizar o código fora
deste projeto, entre em contato com os mantenedores.
