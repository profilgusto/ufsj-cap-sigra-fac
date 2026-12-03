# FAC — Ferramentas de Apoio à Coordenação (UFSJ · Eng. Mecatrônica)
## Documento de Arquitetura

> Status: **proposta para revisão** · versão 0.1 · 2026-07-06
> Escopo desta versão: modelo de dados, arquitetura de infraestrutura, fluxos e telas.
> A extração completa dos PPCs fica para depois — aqui definimos apenas o **schema** e disciplinas de exemplo.

---

## 1. Objetivo e escopo

Aplicação web para auxiliar a coordenação do curso de Engenharia Mecatrônica da UFSJ na
confecção semestral dos **planos de ensino** das disciplinas de graduação, gerando ao final
um PDF por disciplina no template oficial do curso.

O sistema resolve cinco necessidades:

1. Mapear as informações **fixas** de cada disciplina (a partir dos PPC 2010 e 2023) em dados estruturados.
2. Dashboard listando as disciplinas por PPC, permitindo atrelar cada disciplina a professor(es) para cada período (e.g., 2026.1, 2026.2, etc.).
3. Dashboard de cadastro de professores (nome + departamento + email institucional).
4. Envio de um **link** a cada professor para que edite os campos variáveis da disciplina que ministrará no período.
5. Geração do **PDF completo** do plano de ensino no template do curso, quando o professor concluir.

**Veredito de factibilidade:** viável com a stack proposta. O único item de esforço/risco
relevante é a extração fiel dos PPCs (§8), tratada como etapa separada e assistida por revisão humana.

---

## 2. Glossário dos campos do plano de ensino

Os campos do documento se dividem em três naturezas (conforme o template e o PPC):

### 2.1 Campos FIXOS (vêm do PPC, imutáveis por semestre, read-only na app)

| Campo no plano | Origem no ementário do PPC | Observação |
|---|---|---|
| Disciplina | `COMPONENTE CURRICULAR` | |
| Período | `PERÍODO` | ex.: "1º" |
| Currículo | `CURRÍCULO` | 2010 ou 2023 |
| Unidade Acadêmica | `UNIDADE ACADÊMICA` | ex.: DTECH |
| Pré-requisito | `PRÉ-REQUISITO` | pode ser "não há" |
| Correquisito | `CORREQUISITO` | pode ser "não há" |
| CH Total | `CARGA HORÁRIA > TOTAL` | numérico, em horas; ex.: 60 |
| CH Prática | `CARGA HORÁRIA > PRÁTICA` | numérico, em horas; null quando o PPC não discrimina teórica/prática |
| CH Teórica | `CARGA HORÁRIA > TEÓRICA` | numérico, em horas; null quando o PPC não discrimina teórica/prática |
| Grau | `GRAU ACADÊMICO` | ex.: Bacharelado |
| Ementa | `EMENTA` | texto corrido |
| Objetivos | `OBJETIVOS` | texto corrido |
| Bibliografia Básica | `BIBLIOGRAFIA BÁSICA` | lista, com formatação rica (negrito no título, "E-book") |
| Bibliografia Complementar | `BIBLIOGRAFIA COMPLEMENTAR` | lista |

Campos que o PPC traz mas o template do plano **não** usa (guardamos como metadados, úteis para busca): `NATUREZA` (Obrigatória/Optativa), `TURNO`, `CÓDIGO SIGAA`.

> **Requisito crítico:** os campos fixos devem refletir **exatamente** o PPC. Por isso a
> bibliografia é armazenada preservando o texto original (ver §5.1).

### 2.2 Campos VARIÁVEIS (preenchidos pelo professor, por semestre)

| Campo | Regras (de `plano-de-ensino-informações-importantes.md`) |
|---|---|
| Conteúdo Programático | livre |
| Metodologia de Ensino | livre |
| Controle de Frequência e Critérios de Avaliação | deve detalhar **(i)** forma de controle de frequência e **(ii)** critérios de avaliação; se houver prova substitutiva, informar **público elegível** e **nota mínima** |

Os campos editáveis pelos professores deve ser texto rico, permitindo negrito, itálico, listas, tabelas, etc.

### 2.3 Campos ESPECIAIS

| Campo | Definição |
|---|---|
| Docente(s) Responsável(is) | lista de professores atribuída por disciplina, a cada semestre (aparece no cabeçalho e na assinatura) |
| Ano | do semestre letivo corrente (global) |
| Semestre | 1 ou 2 (global) |

---

## 3. Modelo de domínio

```
PPC (2010, 2023)
  └── Disciplina (campos fixos)            [read-only, origem PPC]
                    │
Semestre (2026/2)   │
        │           │
        └────► Oferta ◄──── N:N ────► Professor
                 │  (campos variáveis + status)
                 └── TokenEdicao (link mágico expirável)
                 └── PlanoPDF (snapshot congelado + arquivo no Garage (S3))
```

- **PPC** — currículo (2010 ou 2023). Regra de uso (item 4 das informações importantes):
  turmas dos **8 primeiros períodos** usam o PPC novo (2023); períodos posteriores usam o antigo (2010).
- **Disciplina** — campos fixos; pertence a um PPC. Não editável pela app.
- **Professor** — nome + email institucional.
- **Semestre** — semestre letivo (ano + número); global.
- **Oferta** — entidade central: `Disciplina × Semestre`, com os campos variáveis e o status.
  Relaciona-se N:N com Professor (docentes responsáveis).
- **TokenEdicao** — JWT assinado e expirável atrelado a uma Oferta; dá acesso de edição sem login.
- **PlanoPDF** — ao gerar o PDF, congela-se um **snapshot** de todos os campos (fixos+variáveis+especiais)
  e guarda-se o arquivo no Garage (S3). Protege o histórico caso o PPC mude no futuro.

---

## 4. Esquema do banco (Postgres)

Nomes ilustrativos; ORM sugerido: Drizzle (ou Prisma). Migrations versionadas.

```sql
ppc(
  id, ano int,                       -- 2010 | 2023
  rotulo text                        -- "PPC 2023 (Estrutura Curricular 2023)"
)

disciplina(
  id, ppc_id fk,
  componente_curricular text,        -- "Algoritmos e Estrutura de Dados I"
  periodo text,                      -- "1º"
  curriculo text,                    -- "2023"
  unidade_academica text,            -- "DTECH"
  grau text,                         -- "Bacharelado"
  natureza text,                     -- "Obrigatória" | "Optativa"
  turno text,                        -- "Noturno/Integral"
  codigo_sigaa text null,
  ch_total int, ch_teorica int null, ch_pratica int null,
  pre_requisito text,                -- "não há" | "..."
  correquisito text,
  ementa text,
  objetivos text,
  bibliografia_basica jsonb,         -- [{ ordem, texto_original, ... }]  (ver §5.1)
  bibliografia_complementar jsonb,
  revisado bool default false        -- controle da conferência humana (§8)
)

professor(
  id, nome text, email text unique
)

semestre(
  id, ano int, numero int,           -- 2026, 2
  ativo bool                         -- semestre corrente
  unique(ano, numero)
)

oferta(
  id, disciplina_id fk, semestre_id fk,
  conteudo_programatico text,
  metodologia_ensino text,
  controle_freq_avaliacao text,
  status text,                       -- nao_iniciado|em_edicao|enviado|pdf_gerado
  atualizado_em timestamptz,
  unique(disciplina_id, semestre_id)
)

oferta_professor(                    -- N:N docentes responsáveis
  oferta_id fk, professor_id fk,
  primary key(oferta_id, professor_id)
)

token_edicao(
  id, oferta_id fk,
  jwt_jti text,                      -- id do token para revogação
  expira_em timestamptz,
  usado_em timestamptz null
)

plano_pdf(
  id, oferta_id fk,
  snapshot jsonb,                    -- todos os campos congelados
  minio_key text,                    -- caminho do PDF no bucket
  gerado_em timestamptz
)
```

---

## 5. Estrutura do JSON de dados fixos (extração dos PPCs)

Arquivo por PPC (ex.: `data/ppc-2023.json`), fonte de verdade dos campos fixos, importado
para o banco após conferência. Schema:

```json
{
  "ppc": { "ano": 2023, "rotulo": "Estrutura Curricular 2023" },
  "disciplinas": [
    {
      "componente_curricular": "Algoritmos e Estrutura de Dados I",
      "periodo": "1º",
      "curriculo": "2023",
      "unidade_academica": "DTECH",
      "grau": "Bacharelado",
      "natureza": "Obrigatória",
      "turno": "Noturno/Integral",
      "codigo_sigaa": null,
      "ch_total": 60,
      "ch_teorica": 30,
      "ch_pratica": 30,
      "pre_requisito": "não há",
      "correquisito": "não há",
      "ementa": "Posição e contribuições da Computação no desenvolvimento científico e tecnológico, com ênfase nas Engenharias. Breve histórico do desenvolvimento de computadores e linguagens de computação. Sistema de numeração, algoritmo, conceitos básicos de linguagens de programação, comandos de controle, estruturas homogêneas, funções e estruturas heterogêneas.",
      "objetivos": "Ao final da disciplina, o(a) discente deverá ser capaz de: (I) compreender conceitos fundamentais sobre organização e uso de um computador digital; (II) compreender aplicações da computação para a Engenharia; (III) desenvolver a lógica e o algoritmo; (IV) expressar algoritmos em linguagens de programação; (V) resolver problemas em forma de algoritmo.",
      "bibliografia_basica": [
        { "ordem": 1, "texto": "GUIMARÃES, A. M.; LAGES, N. A. C. L. Algoritmos e estrutura de dados. Rio de Janeiro: LTC, 1994." },
        { "ordem": 2, "texto": "MENÉNDEZ, A. Simplificando algoritmos. Rio de Janeiro: LTC, 2023. E-Book." },
        { "ordem": 3, "texto": "PIVA JUNIOR, D.; ENGELBRECHT, A. de M.; NAKAMITI, G. S.; BIANCHI, F. Algoritmos e programação de computadores. Rio de Janeiro: LTC, 2019. E-Book." }
      ],
      "bibliografia_complementar": [
        { "ordem": 1, "texto": "MIZRAHI, Victorine V. Treinamento em linguagem C++: módulo 1. 2. ed. São Paulo: Pearson Prentice Hall, 2006." },
        { "ordem": 2, "texto": "SCHILDT, Herbert. C completo e total. 3. ed. São Paulo: Makron Books, 1997." },
        { "ordem": 3, "texto": "FLANAGAN, David. JavaScript: o guia definitivo. Porto Alegre: Bookman, 2014. E-Book." },
        { "ordem": 4, "texto": "LAMBERT, Kenneth A. Fundamentos de Python: primeiros programas. São Paulo: Cengage Learning Brasil, 2022. E-Book." },
        { "ordem": 5, "texto": "HORSTMANN, Cay. Conceitos de computação com Java. Porto Alegre: Bookman, 2009. E-Book." }
      ]
    }
  ]
}
```

### 5.1 Formatação da bibliografia

O PPC destaca **títulos das obras em negrito** e "E-Book"/edições em itálico. Duas opções:

- **A (recomendada agora):** guardar `texto` como string única (fiel ao conteúdo), sem marcação.
  Simples, 100% fiel ao texto; perde apenas o negrito visual.
- **B (futuro):** guardar segmentos com marcação (`[{ texto, bold?, italic? }]`) para reproduzir
  o negrito no PDF. Mais trabalho no parser e na revisão.

Eu decido por guardar os segmentos com marcação desde a hora do parser. 

---

## 6. Arquitetura de infraestrutura

### 6.1 Stack

| Camada | Tecnologia | Nota |
|---|---|---|
| Frontend + Backend | **Next.js** (App Router) + React + TypeScript | UI e API routes no mesmo serviço |
| Estilo | **Tailwind CSS** | paleta UFSJ pré-configurada (§7) |
| Banco | **PostgreSQL 16** | volume persistente |
| Objeto/arquivos | **Garage** (S3-compatible) | PDFs gerados, logo, assets |
| ORM | **Drizzle** (ou Prisma) | migrations versionadas |
| Validação | **Zod** | compartilhada form ↔ API |
| Auth admin | **NextAuth** (magic link/credenciais) | só coordenação |
| Auth professor | **JWT assinado** (HS256) com `oferta_id` + expiração | sem conta, via link |
| Geração de PDF | **Playwright/Chromium headless** renderizando HTML | fidelidade ao template |
| Email | SMTP institucional (prod) · **Mailpit** (dev) | links e lembretes |

**Por que Chromium/Playwright para o PDF:** o template é uma tabela densa com bordas finas,
faixa vermelha e logo — HTML+CSS reproduz isso quase pixel-perfect. `@react-pdf/renderer`
reproduz tabelas complexas com mais dificuldade; não recomendado para este layout.

### 6.2 Containers (Docker Compose, mesma rede bridge)

```
┌─────────────────────────────────────────────┐
│ rede: planos-net                             │
│                                              │
│  web ──────► db (postgres)                   │
│   │  ──────► garage                          │
│   │  ──────► pdf-worker (chromium)  [prod]   │
│   └─────────► mailpit            [somente dev]│
└─────────────────────────────────────────────┘
```

- **web** — Next.js. Em dev, hot-reload com volume montado.
- **db** — Postgres 16, volume `pgdata`.
- **garage** — armazenamento S3 (nó único); API :3900 exposta só em dev. `garage-init` faz o bootstrap (layout, bucket, chave).
- **pdf-worker** — serviço com Chromium para geração de PDF (isola uso de memória).
  Em dev pode rodar embutido no `web`; em prod, dedicado.
- **mailpit** — captura de emails em dev (não vai para prod).

### 6.3 Modos dev e produção

- `docker-compose.yml` — base (web, db, garage).
- `docker-compose.override.yml` — **dev**: hot-reload, portas expostas, mailpit, API S3 do Garage.
- `docker-compose.prod.yml` — **prod**: build otimizado (multi-stage), pdf-worker dedicado,
  sem portas de dev, secrets via variáveis de ambiente, SMTP real.

Comandos:
- dev: `docker compose up`
- prod: `docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d`

---

## 7. Identidade visual (paleta oficial UFSJ)

Extraída do Manual de Normas Gráficas (pág. 34). Configurar em `tailwind.config` como `theme.extend.colors`:

| Token | Hex | CMYK | Uso |
|---|---|---|---|
| `ufsj.red` | `#C2393E` | C25 M100 Y98 K0 | primária (headers, botões, faixa do PDF) |
| `ufsj.black` | `#373435` | C0 M0 Y0 K100 | texto principal |
| `ufsj.gray` | `#727376` | C0 M0 Y0 K70 | texto secundário, bordas |
| `ufsj.white` | `#FEFEFE` | — | fundo |

Logo: `_references/logo-ufsj.svg` embutido inline (UI e PDF). Marca preferencial horizontal
colorida sobre fundo claro; versão monocromática disponível para contextos escuros.

---

## 8. Extração dos PPCs (etapa separada)

Requisito: campos fixos **idênticos** ao PPC. Estrutura confirmada do ementário (PPC 2023):

- Obrigatórias: seção 5.7.1, a partir da **pág. 50**, agrupadas por período ("1º PERÍODO", ...).
- Optativas: seção 5.7.2, a partir da **pág. 108**.
- Cada disciplina é uma **tabela** com os campos mapeados em §2.1.

Abordagem recomendada (a decidir em fase futura): parser gera JSON rascunho → **tela de
conferência disciplina-a-disciplina** (`disciplina.revisado`) → publicação. Diferença entre
"confiável" e "espero que o parser tenha acertado".

**Nesta fase:** apenas o schema (§5) + 1 disciplina real de exemplo (Algoritmos e Estrutura de Dados I).

---

## 9. Telas e fluxos

### 9.1 Área da Coordenação (admin, com login)

1. **Login** — NextAuth.
2. **Semestres** — criar/ativar semestre letivo (define Ano/Semestre globais); clonar atribuições do anterior.
3. **Disciplinas por PPC** — lista filtrável por PPC/período; atrelar professor(es) a cada disciplina no semestre ativo → cria Oferta.
4. **Professores** — CRUD (nome + email institucional).
5. **Painel do semestre** — status por oferta (Não iniciado / Em edição / Enviado / PDF gerado),
   progresso, botão "enviar link" e "cobrar pendentes".
6. **Geração de PDF** — individual ou em lote (ZIP do semestre).
7. **Conferência de PPC** (§8) — validar dados fixos importados.

### 9.2 Área do Professor (sem login, via link)

1. Acessa link mágico → valida JWT/expiração.
2. Vê os campos **fixos** (read-only) da sua disciplina.
3. Edita os **campos variáveis** (com validações do §2.2).
4. **Preview** do PDF antes de submeter.
5. Submete → status "Enviado"; coordenação pode gerar o PDF final.

---

## 10. Fluxo de geração do PDF

```
dados fixos (disciplina) + variáveis (oferta) + especiais (semestre, docentes)
        │
        ▼
template HTML (paleta UFSJ + logo inline, réplica do template oficial)
        │
        ▼
Chromium headless (Playwright) → PDF A4
        │
        ▼
snapshot congelado (plano_pdf.snapshot) + arquivo no Garage (S3)
        │
        ▼
link de download (individual) / ZIP (lote)
```

### Retenção de PDFs

- **PDFs gerados** (`plano_pdf`, preliminares e anteriores à assinatura): o arquivo no
  Garage é apagado **1 ano** após `gerado_em` (`lib/retencao-pdf.ts`, disparado pelo
  agendador em processo, no máximo 1×/hora). O registro e o snapshot **permanecem**
  (`arquivo_removido_em` marca a expiração); o PDF pode ser gerado de novo a qualquer
  momento pelo download da oferta.
- **Planos assinados** (`plano_assinado`): **permanentes**. Reenviar torna o mais recente o
  titular e preserva o anterior (`plano_assinado_anterior`, objeto mantido no Garage).
  Ofertas com plano assinado **não podem ser reinicializadas**.

---

## 11. Decisões técnicas em aberto (para a revisão)

1. **ORM**: Drizzle (leve, recomendado) 
2. **Bibliografia**: com marcação de negrito 
3. **pdf-worker** dedicado desde já
4. **Assinatura no PDF**: o rodapé traz "Docente Responsável" e "Coordenador"; a versão enviada
**não precisa** ser assinada (item 1 das informações). Manter as linhas de assinatura em branco? Pode manter os campos de assinatura em branco, fiel ao template, pois serão poseteriormente assinadas pelo gov.br
5. **Regra 8-primeiros-períodos** (PPC 2023 vs 2010):  sugestão automática + override maual

---

## 12. Roadmap sugerido

1. **Fase 0 — Fundação** (após aprovação deste doc): scaffold do repo, docker-compose (dev+prod),
   Next+Tailwind com paleta, Postgres + schema + migrations, armazenamento S3. App vazia de ponta a ponta.
2. **Fase 1 — Dados fixos**: schema JSON + import + tela de conferência; extração assistida dos PPCs.
3. **Fase 2 — CRUD admin**: professores, semestres, atribuição disciplina↔professor (Ofertas).
4. **Fase 3 — Fluxo do professor**: links mágicos, edição dos variáveis, validações, preview.
5. **Fase 4 — PDF**: template HTML fiel, Chromium, snapshot, download individual e em lote.
6. **Fase 5 — Refinos**: lembretes por email, clonar semestre, painel de progresso.


Roadmap aprovado!

```
