import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * Segmento de texto com marcação, usado na bibliografia para preservar
 * a formatação exata do PPC (títulos em negrito, "E-Book" em itálico).
 * Decisão §5.1-B do doc de arquitetura.
 */
export type SegmentoTexto = {
  texto: string;
  bold?: boolean;
  italic?: boolean;
};

export type ReferenciaBibliografica = {
  ordem: number;
  segmentos: SegmentoTexto[];
};

/** Uma disciplina optativa de outro curso do CAP: curso ofertante, nome e código no SIGAA. */
export type OptativaOutroCurso = {
  curso: string;
  nome: string;
  codigo: string;
};

/**
 * Curso de graduação do CAP. As demais entidades pertencem a um curso
 * diretamente (`aluno`, `semestre`, `ppc`) ou por derivação
 * (`disciplina → ppc`, `oferta → semestre`, `solicitacao → semestre`).
 */
export const curso = pgTable("curso", {
  id: uuid("id").primaryKey().defaultRandom(),
  nome: text("nome").notNull(), // "Engenharia Mecatrônica"
  /** Slug usado na URL (`?curso=mecatronica`). */
  sigla: text("sigla").notNull().unique(),
  /** Cabeçalho do PDF do plano de ensino, em caixa alta. */
  nomeCoordenadoria: text("nome_coordenadoria").notNull(),
  /** Reply-to dos emails do curso; NULL = sem reply-to específico. */
  emailCoordenacao: text("email_coordenacao"),
  /** Assinatura do PDF; NULL = linha de assinatura sem nome. */
  nomeCoordenador: text("nome_coordenador"),
  /** Inativo some dos seletores, mas os dados permanecem. */
  ativo: boolean("ativo").notNull().default(true),
  /** Quantidade de períodos do curso (ex.: 10; Ent. Comp e IA, 8). */
  periodos: integer("periodos").notNull().default(10),
});

/**
 * Papel do usuário interno:
 * - colegiado — vinculado a um curso (`cursoId` obrigatório); só lê, em modo
 *   somente leitura, os cards da seção "Dados" do /inicio (não usa as
 *   ferramentas). Futuramente terá função própria na revisão dos planos.
 * - coordenação — vinculada a um curso (`cursoId` obrigatório); lê e edita
 *   Dados e Ferramentas, restrita a esse curso (nem vê o seletor de curso).
 * - sigra — como a coordenação, porém de todos os cursos (`cursoId` NULL), e
 *   também gere a graduação (cursos, semestres letivos, PPC por período).
 * - admin — tudo, em todos os cursos, mais as funções exclusivas (usuários,
 *   log de atividades, exclusões).
 */
export type PapelUsuario = "colegiado" | "coordenacao" | "sigra" | "admin";

/** Usuário interno da aplicação (login por email + senha). */
export const usuario = pgTable("usuario", {
  id: uuid("id").primaryKey().defaultRandom(),
  nome: text("nome").notNull(),
  email: text("email").notNull().unique(),
  /** Hash scrypt no formato "scrypt:N:r:p:salt:hash" (ver `lib/senha.ts`). */
  senhaHash: text("senha_hash").notNull(),
  papel: text("papel").$type<PapelUsuario>().notNull().default("colegiado"),
  /** Curso da coordenação ou do colegiado (obrigatório). NULL em admin e SIGRA. */
  cursoId: uuid("curso_id").references(() => curso.id),
  /** Desativado não consegue entrar nem manter sessão. */
  ativo: boolean("ativo").notNull().default(true),
  criadoEm: timestamp("criado_em", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type StatusSolicitacaoCadastro = "pendente" | "aceita" | "rejeitada";

/**
 * Pedido de conta feito pela própria pessoa no portal público, com o email
 * verificado por código. Um admin aceita (cria o `usuario` com o papel pedido
 * e envia o convite de senha) ou rejeita. `cursoId` NULL só no papel SIGRA.
 */
export const solicitacaoCadastro = pgTable(
  "solicitacao_cadastro",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nome: text("nome").notNull(),
    email: text("email").notNull(),
    /** Papel pedido: coordenação e colegiado (com curso) ou SIGRA (sem curso). */
    papel: text("papel")
      .$type<Exclude<PapelUsuario, "admin">>()
      .notNull()
      .default("coordenacao"),
    cursoId: uuid("curso_id").references(() => curso.id),
    status: text("status")
      .$type<StatusSolicitacaoCadastro>()
      .notNull()
      .default("pendente"),
    criadoEm: timestamp("criado_em", { withTimezone: true })
      .notNull()
      .defaultNow(),
    decididoEm: timestamp("decidido_em", { withTimezone: true }),
    decididoPor: text("decidido_por"),
  },
  (t) => [
    // No máximo um pedido pendente por email.
    uniqueIndex("solicitacao_cadastro_pendente_idx")
      .on(t.email)
      .where(sql`${t.status} = 'pendente'`),
  ],
);

/** Currículo (estrutura curricular) de um curso, ex.: 2010 ou 2023. */
export const ppc = pgTable(
  "ppc",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cursoId: uuid("curso_id")
      .notNull()
      .references(() => curso.id),
    ano: integer("ano").notNull(), // 2010 | 2023
    rotulo: text("rotulo").notNull(), // "Estrutura Curricular 2023"
    /**
     * Faixa de períodos em que este PPC é o vigente (ambos inclusivos).
     * NULL = vale para todos os períodos. Ex. Mecatrônica: 2023 → 1..8,
     * 2010 → 9..10 (ver `disciplinaVigente` em lib/disciplinas-opcoes.ts).
     */
    vigenteDe: integer("vigente_de"),
    vigenteAte: integer("vigente_ate"),
    /**
     * PDF do PPC, caminho relativo a `web/public/` (ex.:
     * "ppcs-cursos-cap/civil/civil 2023.pdf"). O ano que vale é o do nome do
     * arquivo, não as datas de assinatura dentro do documento.
     */
    arquivoPdf: text("arquivo_pdf"),
  },
  (t) => [unique().on(t.cursoId, t.ano)],
);

/** Campos FIXOS da disciplina — origem: ementário do PPC; read-only na app. */
export const disciplina = pgTable(
  "disciplina",
  {
  id: uuid("id").primaryKey().defaultRandom(),
  ppcId: uuid("ppc_id")
    .notNull()
    .references(() => ppc.id),
  componenteCurricular: text("componente_curricular").notNull(),
  periodo: text("periodo").notNull(), // "1º"
  curriculo: text("curriculo").notNull(), // "2023"
  unidadeAcademica: text("unidade_academica").notNull(), // "DTECH"
  grau: text("grau").notNull(), // "Bacharelado"
  natureza: text("natureza").notNull(), // "Obrigatória" | "Optativa"
  turno: text("turno"), // "Noturno/Integral"
  codigoSigaa: text("codigo_sigaa"),
  chTotal: integer("ch_total").notNull(), // 60
  // null quando o PPC não discrimina teórica/prática (ex.: trabalho de
  // contextualização, cuja carga é só "total").
  chTeorica: integer("ch_teorica"),
  chPratica: integer("ch_pratica"),
  preRequisito: text("pre_requisito").notNull(), // "não há" | "..."
  correquisito: text("correquisito").notNull(),
  ementa: text("ementa").notNull(),
  objetivos: text("objetivos").notNull(),
  bibliografiaBasica: jsonb("bibliografia_basica")
    .$type<ReferenciaBibliografica[]>()
    .notNull(),
  bibliografiaComplementar: jsonb("bibliografia_complementar")
    .$type<ReferenciaBibliografica[]>()
    .notNull(),
  /** Página do arquivo PDF do PPC onde está a ementa (para a conferência). */
  paginaPpc: integer("pagina_ppc"),
  /** Conferência humana da extração do PPC (§8). */
  revisado: boolean("revisado").notNull().default(false),
  },
  (t) => [unique().on(t.ppcId, t.componenteCurricular)],
);

/**
 * Equivalência entre disciplinas de currículos distintos (Tabela 2 do PPC).
 * Relação N:N simétrica: cada par é gravado UMA vez em ordem canônica
 * (`disciplina_a_id < disciplina_b_id`), então os equivalentes de uma
 * disciplina X são as linhas onde X aparece em qualquer das duas colunas.
 * A tabela de equivalências da UI é derivada por cruzamento desses pares.
 */
export const disciplinaEquivalencia = pgTable(
  "disciplina_equivalencia",
  {
    disciplinaAId: uuid("disciplina_a_id")
      .notNull()
      .references(() => disciplina.id, { onDelete: "cascade" }),
    disciplinaBId: uuid("disciplina_b_id")
      .notNull()
      .references(() => disciplina.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.disciplinaAId, t.disciplinaBId] })],
);

/**
 * Discente com vínculo ativo — sincronizado com a "Lista de Email dos Alunos
 * com Vínculo" do SIGAA (Portal do Coordenador), via upload do PDF na página
 * /alunos ou `npm run import:alunos`. A sincronização é espelho: remove quem
 * saiu da lista. Por decisão de privacidade, guarda SOMENTE nome, matrícula,
 * email e período de ingresso — nada de CPF/RG/nascimento/telefones.
 */
export const aluno = pgTable("aluno", {
  id: uuid("id").primaryKey().defaultRandom(),
  cursoId: uuid("curso_id")
    .notNull()
    .references(() => curso.id),
  // Matrícula é única na universidade toda, não por curso.
  matricula: text("matricula").notNull().unique(),
  nome: text("nome").notNull(),
  email: text("email"),
  /** Ano-semestre de ingresso no formato do SIGAA, ex.: "2022.2". */
  periodoIngresso: text("periodo_ingresso").notNull().default(""),
});

export const professor = pgTable("professor", {
  id: uuid("id").primaryKey().defaultRandom(),
  nome: text("nome").notNull(),
  departamento: text("departamento").notNull(), // ex.: "DTECH"
  email: text("email").notNull().unique(), // institucional
  /**
   * Quando o docente viu o tour de onboarding da página de edição. Persiste
   * entre períodos e navegadores, para exibi-lo uma única vez. NULL = ainda não
   * viu. Como o link é por oferta (não por docente), a dispensa marca todos os
   * professores da oferta — indistinguíveis em disciplinas co-lecionadas.
   */
  tutorialEditorVistoEm: timestamp("tutorial_editor_visto_em", {
    withTimezone: true,
  }),
});

/** Semestre letivo de um curso (Ano/Semestre do plano); no máximo um ativo por curso. */
export const semestre = pgTable(
  "semestre",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cursoId: uuid("curso_id")
      .notNull()
      .references(() => curso.id),
    ano: integer("ano").notNull(), // 2026
    numero: integer("numero").notNull(), // 1 | 2
    ativo: boolean("ativo").notNull().default(false),
    /** Janela das solicitações de inscrição (casos omissos) — toggle da coordenação. */
    inscricoesAbertas: boolean("inscricoes_abertas").notNull().default(false),
    /**
     * Programação da janela: no instante `inscricoesProgramadoEm`, o campo
     * `inscricoesAbertas` passa a valer `inscricoesProgramadoAbrir`. Aplicada
     * preguiçosamente na primeira leitura após o horário (ver lib/semestre.ts).
     * Ambos NULL = sem programação ativa.
     */
    inscricoesProgramadoEm: timestamp("inscricoes_programado_em", {
      withTimezone: true,
    }),
    inscricoesProgramadoAbrir: boolean("inscricoes_programado_abrir"),
  },
  (t) => [
    unique().on(t.cursoId, t.ano, t.numero),
    // Garante no banco a convenção "no máximo um semestre ativo por curso".
    uniqueIndex("semestre_ativo_por_curso")
      .on(t.cursoId)
      .where(sql`ativo`),
  ],
);

/**
 * Grade "PPC por período" de um semestre letivo: qual PPC rege cada período do
 * curso naquele semestre (o PPC novo começa no 1º período e avança a cada
 * semestre). Semestre sem linhas herda a grade do semestre anterior do curso
 * (ver lib/ppc-grade.ts). A do semestre ativo é espelhada em `ppc.vigente_de/ate`,
 * que as demais telas já leem.
 */
export const semestrePpc = pgTable(
  "semestre_ppc",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    semestreId: uuid("semestre_id")
      .notNull()
      .references(() => semestre.id, { onDelete: "cascade" }),
    periodo: integer("periodo").notNull(), // 1..curso.periodos
    ppcId: uuid("ppc_id")
      .notNull()
      .references(() => ppc.id),
  },
  (t) => [unique().on(t.semestreId, t.periodo)],
);

/**
 * Etapas do processo do plano de ensino, na ordem do fluxo:
 * - aguardando_link — oferta criada, link ainda não enviado ao docente.
 * - link_enviado — link/email enviado (carimbo em `linkEnviadoEm`).
 * - link_aberto — docente abriu o link pela primeira vez (`linkAbertoEm`).
 * - em_preenchimento — docente salvou ao menos um rascunho (`rascunhoSalvoEm`).
 * - aguardando_revisao — docente submeteu; aguarda revisão da coordenação
 *   (`submetidoEm`). Editável só volta em `em_revisao`.
 * - em_revisao — revisor devolveu para ajustes, com `parecerRevisao`; o link
 *   reabre para o docente e, ao reenviar, retorna a `aguardando_revisao`.
 * - finalizado — revisor validou ("Plano validado"); a edição do docente fecha,
 *   mas o PDF continua preliminar até a aprovação em reunião de colegiado.
 * - aprovado — coordenação/SIGRA/admin registrou a aprovação do plano validado
 *   (`aprovadoEm`); só a partir daqui existe o PDF oficial (sem banner
 *   "preliminar") e a coleta para assinatura.
 * - coletado_assinatura — a coordenação baixou o PDF oficial para colher as
 *   assinaturas fora do sistema (`coletadoEm`). Etapa terminal: continua
 *   valendo como plano finalizado (PDF oficial, edição fechada), só registra
 *   que já foi coletado. O arquivamento do PDF assinado (`planoAssinado`) não
 *   muda o status — é ele que distingue, na tela, o plano já assinado.
 */
export type StatusOferta =
  | "aguardando_link"
  | "link_enviado"
  | "link_aberto"
  | "em_preenchimento"
  | "aguardando_revisao"
  | "em_revisao"
  | "finalizado"
  | "aprovado"
  | "coletado_assinatura";

/**
 * Entidade central: Disciplina × Semestre.
 * Campos variáveis são texto rico (HTML sanitizado do editor).
 */
export const oferta = pgTable(
  "oferta",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    disciplinaId: uuid("disciplina_id")
      .notNull()
      .references(() => disciplina.id),
    semestreId: uuid("semestre_id")
      .notNull()
      .references(() => semestre.id),
    /** Só cursos que usam o campo (hoje, Engenharia Civil): ver `lib/competencias.ts`. */
    competenciasHabilidades: text("competencias_habilidades"), // HTML
    conteudoProgramatico: text("conteudo_programatico"), // HTML
    metodologiaEnsino: text("metodologia_ensino"), // HTML
    controleFreqAvaliacao: text("controle_freq_avaliacao"), // HTML
    status: text("status")
      .$type<StatusOferta>()
      .notNull()
      .default("aguardando_link"),
    /** Último envio do link/email ao docente (avança a `link_enviado`). */
    linkEnviadoEm: timestamp("link_enviado_em", { withTimezone: true }),
    /** Primeiro acesso do docente ao link desta oferta (avança a `link_aberto`). */
    linkAbertoEm: timestamp("link_aberto_em", { withTimezone: true }),
    /** Último "Salvar rascunho" do docente (avança a `em_preenchimento`). */
    rascunhoSalvoEm: timestamp("rascunho_salvo_em", { withTimezone: true }),
    /** Submissão à coordenação (avança a `aguardando_revisao`). */
    submetidoEm: timestamp("submetido_em", { withTimezone: true }),
    /** Última ação do revisor (devolução ou finalização). */
    revisaoAtualizadaEm: timestamp("revisao_atualizada_em", {
      withTimezone: true,
    }),
    /** Parecer da última devolução do revisor; exibido ao docente e no email. */
    parecerRevisao: text("parecer_revisao"),
    /** Aprovação do plano validado (avança a `aprovado`). */
    aprovadoEm: timestamp("aprovado_em", { withTimezone: true }),
    /** Coleta do PDF oficial para assinatura (avança a `coletado_assinatura`). */
    coletadoEm: timestamp("coletado_em", { withTimezone: true }),
    /**
     * Última reinicialização do preenchimento. Serve de corte do histórico do
     * plano: o trâmite anterior (submissões, devoluções, validações) não conta
     * mais, nem no PDF. As linhas do log de atividade continuam lá — ele é
     * só-leitura —, apenas deixam de compor o histórico desta oferta.
     */
    reinicializadoEm: timestamp("reinicializado_em", { withTimezone: true }),
    atualizadoEm: timestamp("atualizado_em", { withTimezone: true })
      .notNull()
      .defaultNow(),
    /**
     * Criação da oferta. Uma disciplina pode ter mais de uma oferta (turma) no
     * semestre; não há coluna de turma: o rótulo "Turma A/B…" é derivado da
     * ordem de criação (`lib/oferta.ts`), só quando há mais de uma.
     */
    criadoEm: timestamp("criado_em", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("oferta_disciplina_semestre_idx").on(t.disciplinaId, t.semestreId)],
);

/** Docentes responsáveis (N:N). */
export const ofertaProfessor = pgTable(
  "oferta_professor",
  {
    ofertaId: uuid("oferta_id")
      .notNull()
      .references(() => oferta.id, { onDelete: "cascade" }),
    professorId: uuid("professor_id")
      .notNull()
      .references(() => professor.id, { onDelete: "cascade" }),
    /**
     * Último sinal de vida do docente com a tela de edição do plano aberta
     * (batimento periódico do cliente). Alimenta o aviso de edição simultânea
     * entre co-docentes; não é auditoria.
     */
    presencaEm: timestamp("presenca_em", { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.ofertaId, t.professorId] })],
);

/**
 * Revisores atribuídos a um plano de ensino (N:N): membros do colegiado ou
 * coordenadores do curso da oferta a quem a revisão daquele plano foi
 * entregue. Só organiza a quem cabe revisar — não restringe quem pode.
 */
export const ofertaRevisor = pgTable(
  "oferta_revisor",
  {
    ofertaId: uuid("oferta_id")
      .notNull()
      .references(() => oferta.id, { onDelete: "cascade" }),
    usuarioId: uuid("usuario_id")
      .notNull()
      .references(() => usuario.id, { onDelete: "cascade" }),
    atribuidoEm: timestamp("atribuido_em", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.ofertaId, t.usuarioId] })],
);

/** Link mágico de edição do professor (JWT com jti para revogação). */
export const tokenEdicao = pgTable("token_edicao", {
  id: uuid("id").primaryKey().defaultRandom(),
  ofertaId: uuid("oferta_id")
    .notNull()
    .references(() => oferta.id, { onDelete: "cascade" }),
  /**
   * Docente destinatário do link. É por (oferta, professor), não por oferta:
   * cada co-docente recebe um token próprio, o que permite identificar quem
   * abre/edita e revogar acessos individualmente.
   */
  professorId: uuid("professor_id")
    .notNull()
    .references(() => professor.id, { onDelete: "cascade" }),
  jwtJti: text("jwt_jti").notNull().unique(),
  // O JWT em si NÃO é guardado: é reassinado sob demanda a partir de `jwtJti`
  // e `expiraEm` (ver `assinarTokenEdicao` em lib/token.ts).
  /** Emissão do token == momento em que o link foi enviado ao docente. */
  criadoEm: timestamp("criado_em", { withTimezone: true })
    .notNull()
    .defaultNow(),
  expiraEm: timestamp("expira_em", { withTimezone: true }).notNull(),
  usadoEm: timestamp("usado_em", { withTimezone: true }),
  revogadoEm: timestamp("revogado_em", { withTimezone: true }),
});

/**
 * LEGADO: o FAC não armazena mais PDFs gerados (preliminares/validados); eles
 * são renderizados a cada pedido. Nada grava aqui; `lib/retencao-pdf.ts` apaga
 * do Garage os arquivos restantes e preenche `arquivoRemovidoEm`.
 */
export const planoPdf = pgTable("plano_pdf", {
  id: uuid("id").primaryKey().defaultRandom(),
  ofertaId: uuid("oferta_id")
    .notNull()
    .references(() => oferta.id),
  snapshot: jsonb("snapshot").notNull(),
  minioKey: text("minio_key").notNull(),
  geradoEm: timestamp("gerado_em", { withTimezone: true })
    .notNull()
    .defaultNow(),
  /** Quando o arquivo expirou e saiu do Garage; null = arquivo ainda existe. */
  arquivoRemovidoEm: timestamp("arquivo_removido_em", { withTimezone: true }),
});

/**
 * PDF do plano JÁ ASSINADO (docente + coordenação), enviado pela coordenação
 * depois da coleta e arquivado pelo FAC para consulta futura. Uma linha por
 * oferta (o "titular"): reenviar substitui o arquivo vigente, e o antigo é
 * preservado em `plano_assinado_anterior`. A troca fica no log de atividade.
 */
export const planoAssinado = pgTable("plano_assinado", {
  id: uuid("id").primaryKey().defaultRandom(),
  ofertaId: uuid("oferta_id")
    .notNull()
    .unique()
    .references(() => oferta.id, { onDelete: "cascade" }),
  /** Nome do arquivo como veio do computador de quem enviou. */
  nomeOriginal: text("nome_original").notNull(),
  tamanhoBytes: integer("tamanho_bytes").notNull(),
  minioKey: text("minio_key").notNull(),
  /** Nome de quem enviou a versão vigente (histórico completo no log). */
  enviadoPor: text("enviado_por").notNull(),
  enviadoEm: timestamp("enviado_em", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * Versões anteriores do plano assinado. Ao reenviar, o arquivo novo vira o
 * titular (`plano_assinado`) e o antigo passa para cá, com o objeto mantido no
 * Garage (S3): planos assinados nunca são apagados.
 */
export const planoAssinadoAnterior = pgTable("plano_assinado_anterior", {
  id: uuid("id").primaryKey().defaultRandom(),
  ofertaId: uuid("oferta_id")
    .notNull()
    .references(() => oferta.id, { onDelete: "cascade" }),
  nomeOriginal: text("nome_original").notNull(),
  tamanhoBytes: integer("tamanho_bytes").notNull(),
  minioKey: text("minio_key").notNull(),
  enviadoPor: text("enviado_por").notNull(),
  enviadoEm: timestamp("enviado_em", { withTimezone: true }).notNull(),
  /** Quando e por quem deixou de ser o titular. */
  substituidoEm: timestamp("substituido_em", { withTimezone: true })
    .notNull()
    .defaultNow(),
  substituidoPor: text("substituido_por").notNull(),
});

/** Tipo da solicitação de inscrição (casos omissos), espelha o formulário. */
export type TipoSolicitacao =
  | "quebra_pre_requisito"
  | "extrapolacao_carga_horaria"
  | "primeiro_periodo_vagas"
  | "inconsistencia_historico"
  | "optativa_outro_curso"
  | "outro";

export type StatusSolicitacao =
  | "recebida"
  | "em_analise"
  | "atendida"
  | "parcialmente_atendida"
  | "nao_atendida";

/**
 * Código de 6 dígitos enviado ao email @aluno.ufsj.edu.br para verificar o
 * discente antes de abrir o formulário de solicitação. Expira em 15 minutos;
 * `tentativas` limita a força bruta e `usadoEm` invalida o código (uso ou
 * substituição por um código mais novo).
 */
export const codigoVerificacao = pgTable(
  "codigo_verificacao",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    codigo: text("codigo").notNull(), // 6 dígitos
    tentativas: integer("tentativas").notNull().default(0),
    criadoEm: timestamp("criado_em", { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiraEm: timestamp("expira_em", { withTimezone: true }).notNull(),
    usadoEm: timestamp("usado_em", { withTimezone: true }),
  },
  (t) => [index("codigo_verificacao_email_idx").on(t.email)],
);

/** Fluxos protegidos por limite de tentativas (ver `lib/limite-acesso.ts`). */
export type AcaoTentativa =
  | "login"
  | "reset_senha"
  | "codigo_cadastro"
  | "codigo_inscricao"
  | "palpite_codigo"
  | "feedback";

/**
 * Registro de tentativas para conter força bruta no login e disparo em massa
 * de emails de redefinição de senha. Uma linha por tentativa; o limite é
 * apurado contando as linhas da janela recente. Sem FK para `usuario`: o email
 * tentado frequentemente nem existe — é justamente o caso a barrar.
 */
export const tentativaAcesso = pgTable(
  "tentativa_acesso",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    acao: text("acao").$type<AcaoTentativa>().notNull(),
    /** Alvo do limite: `email:<endereço>` ou `ip:<endereço>`. */
    chave: text("chave").notNull(),
    criadoEm: timestamp("criado_em", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("tentativa_acesso_idx").on(t.acao, t.chave, t.criadoEm)],
);

/**
 * Solicitação de inscrição (caso omisso da inscrição periódica) submetida por
 * um discente com email verificado. O parecer da coordenação fica em
 * `status` + `resposta`; `respondidaEm` marca a conclusão (email enviado).
 */
export const solicitacao = pgTable(
  "solicitacao",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    semestreId: uuid("semestre_id")
      .notNull()
      .references(() => semestre.id),
    /** Protocolo legível (ex.: "INSC-2026.1-A7K2M"), não sequencial. */
    protocolo: text("protocolo").notNull().unique(),
    email: text("email").notNull(),
    nomeCompleto: text("nome_completo").notNull(),
    matricula: text("matricula").notNull(),
    tipo: text("tipo").$type<TipoSolicitacao>().notNull(),
    /** Descrição livre quando tipo === "outro". */
    tipoOutro: text("tipo_outro"),
    /** Relato livre — usado apenas quando tipo === "outro". */
    relato: text("relato"),
    /**
     * Disciplina(s) na(s) qual(is) o discente pretende se matricular
     * (rótulos escolhidos na busca, juntados por " e "). Vale para os quatro
     * tipos de inscrição.
     */
    disciplinasMatricula: text("disciplinas_matricula"),
    /**
     * Subconjunto de `disciplinasMatricula` (mesmos rótulos) que a
     * coordenação marcou como efetivamente matriculado durante a análise —
     * refletido no email de parecer ao concluir.
     */
    disciplinasMatriculaConfirmadas: jsonb(
      "disciplinas_matricula_confirmadas",
    ).$type<string[]>(),
    /**
     * Mesmos componentes de `disciplinasMatricula`, porém como array — os
     * `value` do ChipSelect (componente + PPC), na ordem escolhida, gravados
     * diretamente no envio. Evita depender do split heurístico de " e " sobre
     * o texto (que quebra em componentes cujo nome já contém " e ", como
     * "Cálculo Diferencial e Integral I"). Solicitações anteriores a esta
     * coluna ficam `null` — usar `disciplinasMatriculaEstruturadas` para obter
     * o array com fallback ao parsing do texto legado.
     */
    disciplinasMatriculaSelecao: jsonb(
      "disciplinas_matricula_selecao",
    ).$type<string[]>(),
    /**
     * Disciplina(s) do curso que o discente deseja se desmatricular. Usado apenas
     * no tipo "outro" (rótulos escolhidos na busca, juntados por " e ").
     */
    disciplinasDesmatricula: text("disciplinas_desmatricula"),
    /**
     * Disciplina cujo pré-requisito se deseja quebrar (quebra_pre_requisito) ou
     * a disciplina de pré-requisito já cursada/aprovada (inconsistencia_historico).
     */
    disciplinaQuebra: text("disciplina_quebra"),
    /**
     * Disciplina(s) optativa(s) de outro curso do CAP que o discente deseja
     * se matricular. Uma solicitação pode conter mais de uma.
     */
    optativas: jsonb("optativas").$type<OptativaOutroCurso[]>(),
    /** Legado: optativa única, antes de suportar mais de uma por solicitação. */
    optativaCurso: text("optativa_curso"),
    optativaNome: text("optativa_nome"),
    optativaCodigo: text("optativa_codigo"),
    /** Legado: disciplinas pretendidas + curso de oferta (texto livre). */
    disciplinasPretendidas: text("disciplinas_pretendidas"),
    status: text("status")
      .$type<StatusSolicitacao>()
      .notNull()
      .default("recebida"),
    /** Parecer da coordenação (rascunho até "Concluir e notificar"). */
    resposta: text("resposta"),
    /**
     * Anotações internas do avaliador sobre a análise — visíveis apenas na
     * janela de análise, nunca incluídas no email de parecer ao discente.
     */
    notasInternas: text("notas_internas"),
    respondidaEm: timestamp("respondida_em", { withTimezone: true }),
    /**
     * Sinalização discricionária da coordenação de que o discente possui
     * necessidades especiais — dado sensível: exibido apenas na janela de
     * análise e como símbolo discreto no dashboard, nunca no email de
     * parecer. Marcar/desmarcar em uma solicitação replica para as demais
     * do mesmo discente (ver `alternarNecessidadesEspeciais`).
     */
    necessidadesEspeciais: boolean("necessidades_especiais")
      .notNull()
      .default(false),
    criadoEm: timestamp("criado_em", { withTimezone: true })
      .notNull()
      .defaultNow(),
    atualizadoEm: timestamp("atualizado_em", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("solicitacao_semestre_idx").on(t.semestreId)],
);

export type TipoAnexo = "historico" | "negativa_sigaa" | "adicional";

/** Arquivo anexado à solicitação; o conteúdo vive no Garage (S3) (`minioKey`). */
export const solicitacaoAnexo = pgTable("solicitacao_anexo", {
  id: uuid("id").primaryKey().defaultRandom(),
  solicitacaoId: uuid("solicitacao_id")
    .notNull()
    .references(() => solicitacao.id, { onDelete: "cascade" }),
  tipo: text("tipo").$type<TipoAnexo>().notNull(),
  nomeOriginal: text("nome_original").notNull(),
  contentType: text("content_type").notNull(),
  tamanhoBytes: integer("tamanho_bytes").notNull(),
  minioKey: text("minio_key").notNull(),
});

/** Ação registrada no log de atividades. */
export type AcaoLog =
  | "professor.criado"
  | "professor.atualizado"
  | "professor.removido"
  | "disciplina.criada"
  | "disciplina.atualizada"
  | "disciplina.revisada"
  | "disciplina.removida"
  | "disciplina.equivalencia_atualizada"
  | "semestre.criado"
  | "semestre.ativado"
  | "semestre.removido"
  | "oferta.criada"
  | "oferta.removida"
  | "oferta.professor_atribuido"
  | "oferta.professor_removido"
  | "oferta.revisor_atribuido"
  | "oferta.revisor_removido"
  | "oferta.pdf_gerado"
  | "oferta.link_enviado"
  | "oferta.lembrete_enviado"
  | "oferta.preenchimento_reiniciado"
  | "plano.rascunho_salvo"
  | "plano.enviado"
  | "plano.devolvido"
  | "plano.finalizado"
  | "plano.aprovado"
  | "plano.coletado_assinatura"
  | "plano.assinado_arquivado"
  | "plano.assinado_substituido"
  | "plano.pdf_expirado"
  | "aluno.lista_sincronizada"
  | "aluno.criado"
  | "aluno.atualizado"
  | "aluno.removido"
  | "solicitacao.recebida"
  | "solicitacao.parecer_salvo"
  | "solicitacao.concluida"
  | "solicitacao.janela_aberta"
  | "solicitacao.janela_fechada"
  | "solicitacao.janela_programada"
  | "solicitacao.programacao_removida"
  | "solicitacao.removida"
  | "usuario.criado"
  | "usuario.atualizado"
  | "usuario.senha_redefinida"
  | "usuario.removido"
  | "usuario.cadastro_solicitado"
  | "usuario.cadastro_aceito"
  | "usuario.cadastro_rejeitado"
  | "curso.criado"
  | "curso.atualizado"
  | "curso.ppc_por_periodo";

export type EntidadeLog =
  | "usuario"
  | "aluno"
  | "professor"
  | "disciplina"
  | "semestre"
  | "oferta"
  | "solicitacao"
  | "curso";

/**
 * Trilha de auditoria: registra com timestamp as modificações relevantes
 * (cadastro/remoção de professor, criação de oferta, atribuição de disciplina,
 * edição de plano etc.). Propositalmente SEM chave estrangeira: o histórico
 * deve sobreviver à remoção da entidade que o originou.
 */
export const logAtividade = pgTable(
  "log_atividade",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    criadoEm: timestamp("criado_em", { withTimezone: true })
      .notNull()
      .defaultNow(),
    acao: text("acao").$type<AcaoLog>().notNull(),
    entidade: text("entidade").$type<EntidadeLog>().notNull(),
    entidadeId: uuid("entidade_id"),
    /** Curso a que a ação se refere (sem FK, como o resto do log). */
    cursoId: uuid("curso_id"),
    descricao: text("descricao").notNull(),
    /** Quem originou a ação: "coordenação" ou o docente (via link mágico). */
    ator: text("ator"),
    /** Contexto estruturado adicional (nomes, ids relacionados etc.). */
    dados: jsonb("dados").$type<Record<string, unknown>>(),
  },
  // Ordenação/paginação da tela de auditoria é sempre por data desc.
  (t) => [index("log_atividade_criado_em_idx").on(t.criadoEm.desc())],
);

/** Andamento de um feedback: recebido → em tratamento → finalizado. */
export type StatusFeedback = "recebido" | "em_tratamento" | "finalizado";

/**
 * Feedback enviado por um usuário logado (bug, erro, sugestão). Guarda uma
 * cópia (snapshot) de quem enviou e do contexto técnico no momento do envio,
 * para auxiliar o debug mesmo que o usuário seja alterado ou removido depois.
 * `nota` é privada do admin que trata o feedback.
 */
export const feedback = pgTable(
  "feedback",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    criadoEm: timestamp("criado_em", { withTimezone: true })
      .notNull()
      .defaultNow(),
    mensagem: text("mensagem").notNull(),
    status: text("status")
      .$type<StatusFeedback>()
      .notNull()
      .default("recebido"),
    nota: text("nota"),
    atualizadoEm: timestamp("atualizado_em", { withTimezone: true }),
    usuarioId: uuid("usuario_id").references(() => usuario.id, {
      onDelete: "set null",
    }),
    usuarioNome: text("usuario_nome").notNull(),
    usuarioEmail: text("usuario_email").notNull(),
    usuarioPapel: text("usuario_papel").$type<PapelUsuario>().notNull(),
    /** Nome do curso do usuário no envio (null para SIGRA/admin). */
    cursoNome: text("curso_nome"),
    /** Caminho (com query) da página em que o usuário estava. */
    pagina: text("pagina").notNull(),
    /** user-agent, viewport, tema, idioma etc. */
    contexto: jsonb("contexto").$type<Record<string, string>>(),
  },
  (t) => [index("feedback_criado_em_idx").on(t.criadoEm.desc())],
);
