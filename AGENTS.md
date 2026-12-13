# AGENTS.md — FAC (UFSJ/CAP/SIGRA)

Guia operacional do repositório: layout, convenções e **roteiro de deploy em produção**.
Para desenvolvimento local veja o `README.md`; para o Next.js, `web/AGENTS.md`.

## Layout

| Pasta | O que é |
|---|---|
| `web/` | App Next.js (App Router, server actions, Drizzle). Auth em `src/lib/auth.ts`, gate otimista em `src/proxy.ts` |
| `pdf-worker/` | Chromium (Playwright) que renderiza HTML → PDF. Interno, sem autenticação |
| `garage/` | Armazenamento S3 (Garage) + `init.sh` de bootstrap |
| `ops/` | `backup.sh` / `restore.sh` (Postgres + bucket) |
| `web/drizzle/` | Migrations SQL **versionadas** — nunca edite uma existente, crie nova |

Convenções que não se quebram:
- Toda server action / rota `/api` autoriza no servidor (`exigirUsuario`, `exigirEdicaoCurso`…), com o `cursoId` derivado da entidade no banco, nunca do cliente.
- IDs vindos da URL passam por `ehUuid` (`src/lib/uuid.ts`) antes de ir ao Postgres.
- HTML do professor só entra no banco via `sanitizarHtmlEditor`.
- O JWT do link de edição **não é guardado**: só `jwt_jti` + `expira_em`; o link é reassinado por `assinarTokenEdicao` (`src/lib/token.ts`).
- Uma disciplina pode ter **várias ofertas** (turmas) no semestre: `oferta` não tem unique em (disciplina, semestre) nem coluna de turma. O rótulo " - Turma A/B…" é derivado da ordem de `criado_em` (`sufixosDeTurma` em `src/lib/oferta.ts`) e só aparece com mais de uma; sempre ache a oferta por `ofertaId`, nunca por (disciplina, semestre). A idempotência de `ofertarObrigatorias` é feita no código (a migration `0043` removeu a unique).
- **PDFs**: o FAC não armazena PDF preliminar nem validado; só os assinados enviados pelos usuários (`plano_assinado`). Todo pedido de PDF é renderizado na hora (`gerarPdfAoVivo` em `src/lib/gerar-pdf.ts`). `plano_pdf` é tabela legada, sem novas escritas.
- Fluxos públicos com código por e-mail usam `conferirCodigoAtomico` + `excedeuLimite`/`registrarTentativa`.

---

# Deploy em produção

Comando base (use sempre os dois arquivos; **nunca** o override de dev):

```bash
export COMPOSE="docker compose -f docker-compose.yml -f docker-compose.prod.yml"
```

## 0. Antes de tocar no servidor (na máquina de desenvolvimento)

1. **Commitar tudo.** O deploy builda a árvore de trabalho; arquivos novos não rastreados (`git status`) ficam de fora de um `git pull` no servidor. Inclua as migrations `web/drizzle/0040_*` e `web/drizzle/meta/*`.
2. Apague o core dump: `rm web/core.30` (~8 GB, pode conter segredos; já está no `.gitignore`).
3. Confira que compila: `cd web && npx tsc --noEmit && npm run build` (se `.next/` for do root por causa do container de dev, rode o build numa cópia ou ajuste o dono).
4. `npm audit --omit=dev` deve dar 0 vulnerabilidades.

## 1. Preparar o `.env` do servidor

Gere **todos** os segredos novos (nada dos valores de dev):

```bash
openssl rand -hex 32            # JWT_SECRET, POSTGRES_PASSWORD, S3_SECRET_KEY, GARAGE_RPC_SECRET
echo "GK$(openssl rand -hex 12)"  # S3_ACCESS_KEY
openssl rand -base64 32         # GARAGE_ADMIN_TOKEN
```

- `JWT_SECRET`: ≥ 32 caracteres, **estável** (trocar invalida os links já enviados aos professores e derruba todas as sessões).
- `APP_URL`: `https://…`, sem barra final (o cookie de sessão só é `Secure` se começar com `https://`; também é a base dos links por e-mail).
- `SMTP_HOST`, `SMTP_PORT` (587 = STARTTLS **obrigatório** em produção; 465 = TLS implícito), `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`.
- `chmod 600 .env`. Nunca commitar.
- A app recusa subir se `JWT_SECRET` < 32 chars / for o de dev, ou se `S3_*`/senha do Postgres forem os padrões. O `garage-init` aborta com os segredos do Garage de dev.
- Sub-path (ex.: `dominio/fac`): `NEXT_PUBLIC_BASE_PATH` é **build arg** (fixado no build) e o compose de produção não o passa — adicione `args: { NEXT_PUBLIC_BASE_PATH: /fac }` em `web.build` se for usar.

## 2. Reverse proxy (TLS)

A porta do `web` só escuta em `127.0.0.1:3000`. O proxy (Traefik/nginx/Caddy) deve:
- terminar TLS e redirecionar HTTP → HTTPS;
- **sobrescrever** o `X-Forwarded-For` com o IP real do cliente (o limite por IP usa o último item; se o proxy apenas repassar o que o cliente mandou, o limite é burlável);
- repassar `Host` e `X-Forwarded-Proto`;
- permitir body de até ~35 MB (uploads do formulário do discente: 3 × 10 MB).

## 3. Deploy

### 3a. Primeira instalação

```bash
git pull
$COMPOSE build
$COMPOSE up -d db garage garage-init pdf-worker     # sobe infra, aguarda o init
```

Migrations e admin inicial rodam num container descartável com as ferramentas de dev (a imagem de produção não tem `drizzle-kit` e o Postgres não publica porta):

```bash
docker build --target dev -t fac-tools ./web
set -a; . ./.env; set +a
NET=planos-de-ensino_planos-net      # confira: docker network ls | grep planos-net
DBURL="postgres://planos:${POSTGRES_PASSWORD}@db:5432/planos"

docker run --rm --network $NET -e DATABASE_URL="$DBURL" fac-tools npx drizzle-kit migrate
docker run --rm --network $NET -e DATABASE_URL="$DBURL" \
  -e FAC_ADMIN_SENHA='<senha-forte-temporaria>' \
  fac-tools node scripts/criar-admin.ts "Nome Completo" admin@ufsj.edu.br
$COMPOSE up -d web
```

Troque a senha do admin no primeiro login (use "esqueci minha senha"). Não rode `seed-contas-teste` em produção.

### 3b. Atualização (o caso desta entrega — inclui a migration `0040`)

```bash
# 1. backup (db + bucket) ANTES de qualquer coisa
$COMPOSE ps                                  # tudo de pé?
COMPOSE="$COMPOSE" ./ops/backup.sh           # gera ops/backups/planos-backup-*.tar.gz (600)
#    copie o pacote para FORA do servidor (e criptografe se sair da rede)

# 2. build das imagens novas (web e pdf-worker mudaram: USER não-root, worker sem JS)
git pull
$COMPOSE build web pdf-worker
docker build --target dev -t fac-tools ./web

# 3. parar o web (o código antigo lê token_edicao.token, que a 0040 apaga)
$COMPOSE stop web

# 4. migrar
set -a; . ./.env; set +a
docker run --rm --network planos-de-ensino_planos-net \
  -e DATABASE_URL="postgres://planos:${POSTGRES_PASSWORD}@db:5432/planos" \
  fac-tools npx drizzle-kit migrate

# 4b. ofertas dos semestres já cadastrados ("ofertada" agora = existir a linha em
#     `oferta`; sem isto, /ofertas e os planos de ensino ficam quase vazios).
#     Obrigatórias da grade de cada semestre + optativas herdando do anterior;
#     idempotente, só acrescenta. Rode primeiro com --dry e confira os números.
OFERTAR="docker run --rm --network planos-de-ensino_planos-net -e DATABASE_URL=postgres://planos:${POSTGRES_PASSWORD}@db:5432/planos fac-tools node scripts/ofertar-semestres-existentes.ts"
$OFERTAR --dry      # simulação
$OFERTAR            # grava

# 4c. PPCs com PDF (migration 0042 já liga os PDFs de web/public/ppcs-cursos-cap/).
#     Bioprocessos 2018 entra pelo import; depois as correções da auditoria e as
#     equivalências (todos idempotentes; --dry simula). Rode com o mesmo DATABASE_URL
#     do container (ou numa imagem fac-tools com o repo montado):
#       node scripts/import-ppc.ts --curso bioprocessos --arquivo "ppcs-cursos-cap/bioprocessos/bio 2018.pdf" ../data/ppc-bioprocessos-2018.json
#       node scripts/corrigir-extracoes-ppc.ts --dry && node scripts/corrigir-extracoes-ppc.ts
#       node scripts/gravar-equivalencias-ppc.ts
#     (a imagem fac-tools precisa de data/ montado em /data → ajuste o caminho ../../data)
#
# 4d. Equivalências de TODOS os cursos com dois PPCs (Bioprocessos 2018↔2023, Civil
#     2018↔2023, Química 2017↔2023, Telecom 2010↔2024; Mecatrônica vem do
#     `seed:equivalencias`). Sem isto a visão "Equivalências" de /disciplinas fica
#     vazia. Lê data/equivalencias-ppc/*.json (commitados); idempotente. Aborta sem
#     gravar nada se algum nome não existir no PPC do banco. Rode --dry antes:
#       node scripts/gravar-equivalencias-ppc.ts --dry
#       node scripts/gravar-equivalencias-ppc.ts
#     (Computação só tem o PPC 2025: sem equivalências por enquanto. Ao cadastrar um
#     novo PPC, crie o JSON data/equivalencias-ppc/<curso>-<antigo>-<novo>.json.)

# 5. subir tudo
$COMPOSE up -d pdf-worker web
$COMPOSE logs -f --tail=100 web
```

Efeitos esperados da versão atual:
- **Todos os usuários logados caem uma vez** (o cookie de sessão agora carrega a referência da senha). Avise a coordenação.
- **Links de edição já enviados continuam válidos** (as linhas e os `jti` ficam). O `DROP COLUMN token` só apaga o JWT em texto puro.
- Trocar a senha passa a derrubar as sessões abertas da conta.

## 4. Verificação pós-deploy (smoke test)

- `curl -I https://<dominio>/` → 200 e headers: `Strict-Transport-Security`, `Content-Security-Policy`, `X-Content-Type-Options`.
- `curl -s -o /dev/null -w '%{http_code}' https://<dominio>/api/dev/gerar-link` → **404**.
- Porta 3000 não alcançável de fora: `curl http://<ip-publico>:3000` deve falhar; idem 5432, 3900, 3901, 3903, 4000.
- Login com o admin; cookie `fac_sessao` com `Secure` + `HttpOnly`.
- Esqueci a senha → e-mail chega (confirma SMTP com TLS). Se falhar com erro de TLS/STARTTLS, o servidor SMTP não oferece STARTTLS na porta configurada.
- Planos de ensino: enviar link a um docente de teste → abrir → salvar rascunho → enviar; na coordenação, copiar o link do docente (reassinado) e abri-lo; devolver para revisão.
- Gerar um PDF: deve sair com a numeração de página no rodapé (o worker roda sem JS; se faltar, ver `pdf-worker/server.mjs`).
- Formulário do discente: pedir o código, errar 5× (deve bloquear), enviar uma solicitação com anexos de teste.
- Rate limit por IP funcionando: 6 logins errados seguidos para o mesmo e-mail → mensagem de "muitas tentativas".
- `docker compose ps`: nenhum container reiniciando; `$COMPOSE logs web | grep -i "insegura"` vazio.

## 5. Rollback

As migrations não têm "down". Se algo der errado após a `0040`:

```bash
$COMPOSE down
git checkout <commit-anterior>
$COMPOSE build
$COMPOSE up -d db garage garage-init
COMPOSE="$COMPOSE" ./ops/restore.sh ops/backups/planos-backup-<STAMP>.tar.gz   # recria o schema (--clean)
$COMPOSE up -d
```

O restore **apaga e recria** as tabelas e sobrescreve objetos do bucket com a mesma chave — só use com o backup do passo 3b.

## 6. Operação contínua

- **Backup** periódico: `COMPOSE="$COMPOSE" ./ops/backup.sh` (cron diário), com retenção e cópia off-site. O pacote tem dados pessoais (históricos escolares, matrículas): permissão 600, criptografe antes de sair do servidor, e **teste o restore** num ambiente descartável.
- **Antivírus dos anexos** (recomendado): `ANTIVIRUS_ENABLED=true` no `.env` e `$COMPOSE --profile antivirus up -d` (~1 GB de RAM). `ANTIVIRUS_REQUIRED=true` faz o envio falhar se o ClamAV cair (padrão: fail-open com aviso no log).
- **Dependências**: `cd web && npm audit --omit=dev` a cada release; atualize `next` com prioridade (já houve CVEs críticos de RCE).
- **Logs**: `$COMPOSE logs -f web`. A trilha de auditoria da app fica em `log_atividade` (tela `/atividade`); contém e-mail e matrícula de discentes — defina retenção (LGPD).
- **PDFs** gerados não são armazenados; o agendador só apaga do Garage os resquícios legados de `plano_pdf`.
- **Imagens `latest`** (`clamav`, `mailpit` no dev): fixe uma tag testada antes de depender delas em produção.

## 7. Pendências conhecidas (não bloqueiam o deploy)

- Criptografia do pacote de backup (`age`/`gpg`) ainda manual.
- `professores/actions.ts`: qualquer coordenação edita professores globais (compartilhados entre cursos).
- CSP com `'unsafe-inline'` em `script-src` (limitação do Next sem nonces).
- Política de senha: mínimo de 8 caracteres, sem complexidade.
- Dívida de lint (regras `react-hooks/*` em alguns componentes de UI).
