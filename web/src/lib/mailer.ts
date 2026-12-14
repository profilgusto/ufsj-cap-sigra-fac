import { readFile } from "node:fs/promises";
import path from "node:path";
import nodemailer, { type SendMailOptions } from "nodemailer";

/** Em dev aponta para o Mailpit do compose; em prod, SMTP institucional. */
const SMTP_PORT = Number(process.env.SMTP_PORT ?? 1025);
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST ?? "localhost",
  port: SMTP_PORT,
  // 465 = TLS implícito; demais portas (587) = STARTTLS, que em produção é
  // OBRIGATÓRIO (sem isso um MITM remove o STARTTLS e lê credenciais e links).
  // Em dev (Mailpit, sem TLS) continua desligado.
  secure: SMTP_PORT === 465,
  requireTLS: process.env.NODE_ENV === "production" && SMTP_PORT !== 465,
  auth: process.env.SMTP_USER
    ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
    : undefined,
});

/** Logo do CAP/UFSJ (PNG: SVG não renderiza em Gmail/Outlook), embutido por CID. */
const LOGO_CID = "logo-cap@fac";

/** Envia o email anexando o logo (inline, via CID) usado no cabeçalho. */
async function enviar(msg: SendMailOptions) {
  let logo: Buffer | null = null;
  try {
    logo = await readFile(path.join(process.cwd(), "public", "logo-cap-email.png"));
  } catch {
    // Sem o arquivo, o email segue sem o logo (o cabeçalho continua legível).
  }
  const attachments = [
    ...(msg.attachments ?? []),
    ...(logo
      ? [
          {
            filename: "logo-cap.png",
            content: logo,
            contentType: "image/png",
            cid: LOGO_CID,
            contentDisposition: "inline" as const,
          },
        ]
      : []),
  ];
  await transporter.sendMail({ ...msg, attachments });
}

/**
 * Endereço remetente único aceito pelo SMTP institucional. Só o *nome exibido*
 * varia por contexto (curso ou genérico); o endereço é sempre este, porque o
 * SMTP institucional rejeita remetentes arbitrários (e SPF/DMARC validam o
 * endereço, não o nome). Aceita `SMTP_FROM` no formato `Nome <addr>` ou só o
 * endereço — em ambos os casos aproveitamos apenas o endereço.
 */
const FROM_ADDRESS = extrairEndereco(process.env.SMTP_FROM) ?? "cemec@ufsj.edu.br";

function extrairEndereco(raw?: string): string | null {
  if (!raw) return null;
  const comAngulos = raw.match(/<([^>]+)>/);
  if (comAngulos) return comAngulos[1].trim();
  const limpo = raw.trim();
  return limpo.includes("@") ? limpo : null;
}

/** Assinatura genérica (emails sem contexto de curso: convite, senha etc.). */
const ASSINATURA = "FAC — Ferramentas de Apoio à Coordenação · UFSJ Campus Alto Paraopeba";

/**
 * Contexto de curso dos emails voltados a discentes/docentes: personaliza o
 * cabeçalho/assinatura, o nome do remetente e define o reply-to da coordenação,
 * mantendo o endereço remetente único (o SMTP institucional rejeita remetentes
 * arbitrários).
 */
export type CursoEmail = { nome: string; emailCoordenacao: string | null };

/**
 * Nome exibido como remetente na caixa de entrada. Comunicações gerais (código
 * de verificação, cadastro/redefinição de senha) se identificam como a
 * faculdade ("SIGRA - FAC"); emails ligados a um curso se identificam pela
 * coordenação do curso ao qual o discente/docente pertence.
 */
function remetenteDe(curso?: CursoEmail) {
  return {
    name: curso ? `Coordenação de ${curso.nome} — UFSJ` : "SIGRA - FAC",
    address: FROM_ADDRESS,
  };
}

function assinaturaDe(curso?: CursoEmail) {
  return curso ? `Coordenadoria do Curso de ${curso.nome} — UFSJ` : ASSINATURA;
}

function cabecalhoDe(curso?: CursoEmail) {
  return curso ? `Coordenação do Curso de ${curso.nome}` : "Campus Alto Paraopeba";
}

const FONTE = "Arial,Helvetica,sans-serif";

/** Escapa texto vindo do usuário antes de interpolar no HTML do email. */
function esc(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Casca visual compartilhada por todos os emails: cabeçalho institucional,
 * corpo injetado e rodapé com a assinatura. Layout em tabelas e estilos
 * inline para compatibilidade com Gmail, Outlook e Apple Mail.
 */
function shellEmail(opts: {
  subtitulo: string;
  corpo: string;
  curso?: CursoEmail;
}) {
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<title>${esc(opts.subtitulo)}</title>
</head>
<body style="margin:0;padding:0;background:#f0eded;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f0eded;">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:14px;overflow:hidden;box-shadow:0 1px 3px rgba(55,52,53,0.12);">

<tr><td style="background:#c2393e;padding:24px 32px;">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="padding-right:16px;vertical-align:middle;"><img src="cid:${LOGO_CID}" width="88" alt="CAP/UFSJ" style="display:block;border:0;height:auto;"></td>
<td style="vertical-align:middle;">
<h1 style="margin:0;font-family:${FONTE};font-size:22px;line-height:1.25;font-weight:700;color:#ffffff;letter-spacing:.3px;">UFSJ - CAP - SIGRA/FAC</h1>
<div style="font-family:${FONTE};font-size:14px;color:rgba(255,255,255,0.9);margin-top:4px;">${esc(cabecalhoDe(opts.curso))}</div>
</td>
</tr></table>
</td></tr>

${opts.corpo}

<tr><td style="padding:8px 32px 32px;">
<hr style="border:none;border-top:1px solid #e7e2e2;margin:0 0 16px;">
<p style="margin:0;font-family:${FONTE};font-size:12px;line-height:1.6;color:#727376;">
${esc(assinaturaDe(opts.curso))}
</p>
</td></tr>

</table>
</td></tr>
</table>
</body>
</html>`;
}

/** Linha "rótulo → valor" usada nos cartões de dados da solicitação. */
function linhaDado(rotulo: string, valor: string) {
  return `<tr>
<td style="padding:10px 0;border-bottom:1px solid #f0eded;font-family:${FONTE};font-size:12px;font-weight:700;letter-spacing:.4px;text-transform:uppercase;color:#727376;vertical-align:top;width:34%;">${esc(rotulo)}</td>
<td style="padding:10px 0;border-bottom:1px solid #f0eded;font-family:${FONTE};font-size:14px;line-height:1.5;color:#373435;">${esc(valor)}</td>
</tr>`;
}

/** Bloco de card com título e lista de itens em marcadores, usado para
 *  detalhar disciplinas/justificativa nos emails de solicitação. */
function blocoLista(titulo: string, itens: string[]) {
  if (itens.length === 0) return "";
  return `
<tr><td style="padding:20px 32px 4px;">
<div style="font-family:${FONTE};font-size:13px;font-weight:700;letter-spacing:.4px;text-transform:uppercase;color:#727376;">${esc(titulo)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:8px;background:#f7f4f4;border:1px solid #e7e2e2;border-radius:12px;">
<tr><td style="padding:12px 18px;">
<ul style="margin:0;padding-left:18px;font-family:${FONTE};font-size:14px;line-height:1.7;color:#373435;">
${itens.map((item) => `<li>${esc(item)}</li>`).join("")}
</ul>
</td></tr>
</table>
</td></tr>`;
}

/** Bloco de card com título e texto livre (justificativa/relato), citação
 *  visual no mesmo estilo do parecer da coordenação. */
function blocoTexto(titulo: string, texto: string) {
  if (!texto) return "";
  return `
<tr><td style="padding:20px 32px 4px;">
<div style="font-family:${FONTE};font-size:13px;font-weight:700;letter-spacing:.4px;text-transform:uppercase;color:#727376;">${esc(titulo)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:10px;background:#f7f4f4;border-left:3px solid #c2393e;border-radius:0 8px 8px 0;">
<tr><td style="padding:14px 18px;font-family:${FONTE};font-size:14px;line-height:1.65;color:#4a4748;white-space:pre-wrap;">${esc(texto)}</td></tr>
</table>
</td></tr>`;
}

/** Linha "disciplina → matriculado/não matriculado" no parecer de solicitação. */
function linhaDisciplina(nome: string, matriculado: boolean) {
  const cor = matriculado
    ? { bg: "#e8f6ee", texto: "#146c43", rotulo: "Matriculado" }
    : { bg: "#fdeeee", texto: "#8a2a2a", rotulo: "Não matriculado" };
  return `<tr>
<td style="padding:8px 0;border-bottom:1px solid #f0eded;font-family:${FONTE};font-size:14px;line-height:1.5;color:#373435;">${esc(nome)}</td>
<td style="padding:8px 0;border-bottom:1px solid #f0eded;text-align:right;white-space:nowrap;">
<span style="display:inline-block;font-family:${FONTE};font-size:12px;font-weight:700;color:${cor.texto};background:${cor.bg};border-radius:12px;padding:3px 10px;">${cor.rotulo}</span>
</td>
</tr>`;
}

/** Botão de ação (CTA) usado nos emails com link. Bulletproof p/ Outlook. */
function botaoEmail(rotulo: string, url: string) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px auto;"><tr><td align="center" style="border-radius:8px;background:#c2393e;">
<a href="${esc(url)}" style="display:inline-block;font-family:${FONTE};font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;padding:14px 32px;border-radius:8px;">${esc(rotulo)}</a>
</td></tr></table>`;
}

/** Bloco de fallback com a URL crua, para quando o botão não é clicável. */
function linkCruEmail(url: string) {
  return `<p style="margin:16px 0 0;font-family:${FONTE};font-size:12px;line-height:1.5;color:#727376;text-align:center;">
Se o botão não funcionar, copie e cole este endereço no navegador:<br>
<a href="${esc(url)}" style="color:#c2393e;word-break:break-all;">${esc(url)}</a>
</p>`;
}

/** HTML do email do código de verificação, com o código em destaque. */
function htmlCodigoVerificacao(codigo: string) {
  // O código é um único texto (não uma caixinha por dígito) para poder ser
  // selecionado e copiado de uma vez como "482913"; os dígitos são separados
  // visualmente por letter-spacing, não por células de tabela. O text-indent
  // compensa o espaçamento à direita do último dígito, mantendo-o centralizado.
  const corpo = `
<tr><td style="padding:36px 32px 8px;">
<h1 style="margin:0;font-family:${FONTE};font-size:20px;font-weight:700;color:#373435;">Confirme seu e-mail</h1>
<p style="margin:12px 0 0;font-family:${FONTE};font-size:15px;line-height:1.6;color:#514e4f;">
Use o código abaixo na página de solicitações de inscrição para continuar.
</p>
</td></tr>

<tr><td style="padding:24px 32px 8px;" align="center">
<div style="font-family:${FONTE};font-size:11px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#727376;margin-bottom:12px;">Seu código de verificação</div>
<div style="display:inline-block;background:#f7f4f4;border:1px solid #dbd6d6;border-radius:12px;padding:18px 24px;font-family:'Courier New',Courier,monospace;font-size:34px;font-weight:700;letter-spacing:14px;text-indent:14px;color:#373435;white-space:nowrap;">${esc(codigo)}</div>
<div style="font-family:${FONTE};font-size:12px;line-height:1.5;color:#727376;margin-top:10px;">Selecione o código acima para copiar.</div>
</td></tr>

<tr><td style="padding:20px 32px 8px;" align="center">
<p style="margin:0;font-family:${FONTE};font-size:13px;line-height:1.5;color:#5c595a;">
O código expira em <strong style="color:#373435;">15 minutos</strong>.
</p>
</td></tr>

<tr><td style="padding:20px 32px 0;">
<p style="margin:0;font-family:${FONTE};font-size:12px;line-height:1.6;color:#727376;">
Se você não solicitou este código, ignore este e-mail.
</p>
</td></tr>`;

  return shellEmail({ subtitulo: "Solicitações de Inscrição", corpo });
}

/** Código de 6 dígitos que verifica o email do discente antes do formulário. */
export async function enviarCodigoVerificacao(opts: {
  para: string;
  codigo: string;
}) {
  await enviar({
    from: remetenteDe(),
    to: opts.para,
    subject: `Código de verificação: ${opts.codigo} — Solicitações de Inscrição`,
    text: [
      `Seu código de verificação é: ${opts.codigo}`,
      ``,
      `Digite-o na página de solicitações de inscrição para continuar.`,
      `O código expira em 15 minutos.`,
      ``,
      `Se você não solicitou este código, ignore este e-mail.`,
      ``,
      ASSINATURA,
    ].join("\n"),
    html: htmlCodigoVerificacao(opts.codigo),
  });
}

/** Confirmação de recebimento da solicitação, com o protocolo e o detalhamento
 *  do que foi pedido (disciplinas, justificativa etc.), para o discente
 *  conferir que os dados enviados estão corretos. */
export async function enviarConfirmacaoSolicitacao(opts: {
  para: string;
  nome: string;
  matricula: string;
  protocolo: string;
  tipoRotulo: string;
  semestre: string;
  /** Disciplina(s) pedidas para matrícula (ChipSelect múltiplo). */
  disciplinasMatricula?: string[];
  /** Disciplina(s) de optativa de outro curso (já formatadas). */
  optativas?: string[];
  /** Disciplina(s) para desmatrícula (tipo "outro"). */
  disciplinasDesmatricula?: string[];
  /** Disciplina cujo pré-requisito se deseja quebrar / não reconhecida. */
  disciplinaQuebra?: string;
  /** Justificativa/relato livre informado no formulário. */
  relato?: string;
  /** Curso do discente: personaliza cabeçalho/assinatura e o reply-to. */
  curso?: CursoEmail;
}) {
  const disciplinasMatricula = opts.disciplinasMatricula ?? [];
  const optativas = opts.optativas ?? [];
  const disciplinasDesmatricula = opts.disciplinasDesmatricula ?? [];

  const corpo = `
<tr><td style="padding:36px 32px 8px;">
<div style="display:inline-block;font-family:${FONTE};font-size:12px;font-weight:700;letter-spacing:.5px;text-transform:uppercase;color:#0f7a43;background:#e7f6ee;border-radius:20px;padding:6px 14px;">✓ Solicitação recebida</div>
<h1 style="margin:16px 0 0;font-family:${FONTE};font-size:20px;font-weight:700;color:#373435;">Recebemos sua solicitação</h1>
<p style="margin:12px 0 0;font-family:${FONTE};font-size:15px;line-height:1.6;color:#514e4f;">
${esc(opts.nome)}, sua solicitação de inscrição periódica referente ao semestre <strong style="color:#373435;">${esc(opts.semestre)}</strong> foi registrada pela coordenação.
</p>
</td></tr>

<tr><td style="padding:24px 32px 4px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f4f4;border:1px solid #e7e2e2;border-radius:12px;">
<tr><td style="padding:6px 20px 18px;">
<div style="font-family:${FONTE};font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#727376;padding-top:14px;">Protocolo</div>
<div style="font-family:'Courier New',Courier,monospace;font-size:26px;font-weight:700;letter-spacing:1px;color:#373435;margin-top:4px;">${esc(opts.protocolo)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:8px;">
${linhaDado("Matrícula", opts.matricula)}
${linhaDado("Tipo", opts.tipoRotulo)}
${linhaDado("Semestre", opts.semestre)}
</table>
</td></tr>
</table>
</td></tr>
${blocoLista("Disciplina(s) para matrícula", disciplinasMatricula)}
${blocoLista(optativas.length > 1 ? "Optativas de outro curso" : "Optativa de outro curso", optativas)}
${opts.disciplinaQuebra ? blocoLista("Pré-requisito envolvido", [opts.disciplinaQuebra]) : ""}
${blocoLista("Disciplina(s) para desmatrícula", disciplinasDesmatricula)}
${blocoTexto("Justificativa informada", opts.relato ?? "")}

<tr><td style="padding:20px 32px 8px;">
<div style="font-family:${FONTE};font-size:13px;font-weight:700;letter-spacing:.4px;text-transform:uppercase;color:#727376;">Próximos passos</div>
<p style="margin:10px 0 0;font-family:${FONTE};font-size:14px;line-height:1.6;color:#514e4f;">
A coordenação vai analisar seu pedido. Assim que a análise for concluída, o <strong style="color:#373435;">parecer será enviado para este mesmo email</strong>. Você não precisa fazer mais nada agora.
</p>
<p style="margin:14px 0 0;font-family:${FONTE};font-size:13px;line-height:1.6;color:#5c595a;">
Guarde o número do protocolo acima — ele identifica sua solicitação em qualquer contato com a coordenação. Confira os dados acima e, se algo estiver incorreto, responda a este e-mail o quanto antes.
</p>
</td></tr>
`;

  const linhasTexto = [
    `${opts.nome},`,
    ``,
    `Sua solicitação de inscrição periódica referente ao semestre ${opts.semestre}`,
    `foi recebida pela coordenação.`,
    ``,
    `Protocolo: ${opts.protocolo}`,
    `Matrícula: ${opts.matricula}`,
    `Tipo: ${opts.tipoRotulo}`,
    `Semestre: ${opts.semestre}`,
  ];
  if (disciplinasMatricula.length > 0) {
    linhasTexto.push(``, `Disciplina(s) para matrícula:`);
    linhasTexto.push(...disciplinasMatricula.map((d) => `- ${d}`));
  }
  if (optativas.length > 0) {
    linhasTexto.push(
      ``,
      optativas.length > 1 ? `Optativas de outro curso:` : `Optativa de outro curso:`,
    );
    linhasTexto.push(...optativas.map((d) => `- ${d}`));
  }
  if (opts.disciplinaQuebra) {
    linhasTexto.push(``, `Pré-requisito envolvido: ${opts.disciplinaQuebra}`);
  }
  if (disciplinasDesmatricula.length > 0) {
    linhasTexto.push(``, `Disciplina(s) para desmatrícula:`);
    linhasTexto.push(...disciplinasDesmatricula.map((d) => `- ${d}`));
  }
  if (opts.relato) {
    linhasTexto.push(``, `Justificativa informada:`, opts.relato);
  }
  linhasTexto.push(
    ``,
    `Próximos passos: a coordenação vai analisar seu pedido e o parecer`,
    `será enviado para este mesmo e-mail após a análise. Você não precisa`,
    `fazer mais nada agora.`,
    ``,
    `Guarde o número do protocolo — ele identifica sua solicitação em`,
    `qualquer contato com a coordenação. Confira os dados acima e, se algo`,
    `estiver incorreto, responda a este e-mail o quanto antes.`,
    ``,
    assinaturaDe(opts.curso),
  );

  await enviar({
    from: remetenteDe(opts.curso),
    to: opts.para,
    replyTo: opts.curso?.emailCoordenacao ?? undefined,
    subject: `Solicitação recebida — protocolo ${opts.protocolo}`,
    text: linhasTexto.join("\n"),
    html: shellEmail({ subtitulo: "Solicitação recebida", corpo, curso: opts.curso }),
  });
}

/** Paleta e ícone do selo de resultado por status final do parecer. */
const ESTILO_STATUS: Record<
  string,
  { bg: string; texto: string; borda: string; icone: string; resumo: string }
> = {
  atendida: {
    bg: "#e7f6ee",
    texto: "#0f7a43",
    borda: "#b6e3c9",
    icone: "✓",
    resumo: "Seu pedido foi deferido.",
  },
  parcialmente_atendida: {
    bg: "#fef7e6",
    texto: "#9a6b00",
    borda: "#f2df9f",
    icone: "◑",
    resumo: "Seu pedido foi parcialmente deferido — veja o parecer abaixo.",
  },
  nao_atendida: {
    bg: "#fdecec",
    texto: "#b42318",
    borda: "#f5c6c2",
    icone: "✕",
    resumo: "Seu pedido foi indeferido — veja o parecer abaixo.",
  },
};

/** Parecer final da coordenação sobre a solicitação. */
export async function enviarParecerSolicitacao(opts: {
  para: string;
  nome: string;
  protocolo: string;
  tipoRotulo: string;
  status: string;
  statusRotulo: string;
  resposta: string;
  /** Disciplinas pedidas para matrícula com a confirmação (marcada durante a
   *  análise) de que o discente foi efetivamente matriculado em cada uma. */
  disciplinasMatricula?: { nome: string; matriculado: boolean }[];
  /** Curso do discente: personaliza cabeçalho/assinatura e o reply-to. */
  curso?: CursoEmail;
}) {
  const st = ESTILO_STATUS[opts.status] ?? {
    bg: "#f0eded",
    texto: "#373435",
    borda: "#dbd6d6",
    icone: "•",
    resumo: "Sua solicitação foi analisada pela coordenação.",
  };

  const blocoDisciplinas = opts.disciplinasMatricula?.length
    ? `
<tr><td style="padding:20px 32px 8px;">
<div style="font-family:${FONTE};font-size:13px;font-weight:700;letter-spacing:.4px;text-transform:uppercase;color:#727376;">Disciplinas solicitadas</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:6px;">
${opts.disciplinasMatricula.map((d) => linhaDisciplina(d.nome, d.matriculado)).join("")}
</table>
</td></tr>`
    : "";

  const blocoParecer = opts.resposta
    ? `
<tr><td style="padding:20px 32px 8px;">
<div style="font-family:${FONTE};font-size:13px;font-weight:700;letter-spacing:.4px;text-transform:uppercase;color:#727376;">Parecer da coordenação</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:10px;background:#f7f4f4;border-left:3px solid #c2393e;border-radius:0 8px 8px 0;">
<tr><td style="padding:14px 18px;font-family:${FONTE};font-size:14px;line-height:1.65;color:#4a4748;white-space:pre-wrap;">${esc(opts.resposta)}</td></tr>
</table>
</td></tr>`
    : "";

  // No (parcial) deferimento a matrícula ainda depende de efetivação no SIGAA:
  // orientamos o discente a conferir o atestado antes de considerar tudo certo.
  const houveDeferimento =
    opts.status === "atendida" || opts.status === "parcialmente_atendida";
  const blocoConferencia = houveDeferimento
    ? `
<tr><td style="padding:20px 32px 8px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff8e6;border:1px solid #f2df9f;border-radius:12px;">
<tr><td style="padding:14px 18px;font-family:${FONTE};font-size:13px;line-height:1.6;color:#7a5c00;">
<strong style="color:#5c4600;">Importante:</strong> confira seu <strong>atestado de matrícula</strong> no SIGAA para confirmar se a(s) disciplina(s) foi(ram) corretamente matriculada(s). Caso encontre alguma divergência, responda a este email informando o protocolo <strong>${esc(opts.protocolo)}</strong>.
</td></tr>
</table>
</td></tr>`
    : "";

  const corpo = `
<tr><td style="padding:36px 32px 8px;">
<div style="display:inline-block;font-family:${FONTE};font-size:12px;font-weight:700;letter-spacing:.5px;text-transform:uppercase;color:${st.texto};background:${st.bg};border:1px solid ${st.borda};border-radius:20px;padding:6px 14px;">${st.icone}&nbsp; ${esc(opts.statusRotulo)}</div>
<h1 style="margin:16px 0 0;font-family:${FONTE};font-size:20px;font-weight:700;color:#373435;">Parecer da sua solicitação</h1>
<p style="margin:12px 0 0;font-family:${FONTE};font-size:15px;line-height:1.6;color:#514e4f;">
${esc(opts.nome)}, sua solicitação de inscrição periódica foi analisada. ${esc(st.resumo)}
</p>
</td></tr>

<tr><td style="padding:24px 32px 4px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f4f4;border:1px solid #e7e2e2;border-radius:12px;">
<tr><td style="padding:6px 20px 14px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:8px;">
${linhaDado("Protocolo", opts.protocolo)}
${linhaDado("Tipo", opts.tipoRotulo)}
${linhaDado("Resultado", opts.statusRotulo)}
</table>
</td></tr>
</table>
</td></tr>
${blocoDisciplinas}
${blocoParecer}
${blocoConferencia}

<tr><td style="padding:20px 32px 8px;">
<p style="margin:0;font-family:${FONTE};font-size:13px;line-height:1.6;color:#5c595a;">
Em caso de dúvidas sobre este parecer, responda a este email informando o protocolo <strong style="color:#373435;">${esc(opts.protocolo)}</strong>.
</p>
</td></tr>
`;

  await enviar({
    from: remetenteDe(opts.curso),
    to: opts.para,
    replyTo: opts.curso?.emailCoordenacao ?? undefined,
    subject: `Parecer da solicitação ${opts.protocolo} — ${opts.statusRotulo}`,
    text: [
      `${opts.nome},`,
      ``,
      `Sua solicitação "${opts.tipoRotulo}" (protocolo ${opts.protocolo})`,
      `foi analisada pela coordenação.`,
      ``,
      `Resultado: ${opts.statusRotulo}`,
      ``,
      ...(opts.disciplinasMatricula?.length
        ? [
            `Disciplinas solicitadas:`,
            ...opts.disciplinasMatricula.map(
              (d) =>
                `- ${d.nome}: ${d.matriculado ? "matriculado" : "não matriculado"}`,
            ),
            ``,
          ]
        : []),
      ...(opts.resposta ? [`Parecer:`, opts.resposta, ``] : []),
      ...(houveDeferimento
        ? [
            `Importante: confira seu atestado de matrícula no SIGAA para`,
            `confirmar se a(s) disciplina(s) foi(ram) corretamente matriculada(s).`,
            `Caso encontre alguma divergência, responda a este e-mail informando`,
            `o protocolo ${opts.protocolo}.`,
            ``,
          ]
        : []),
      `Em caso de dúvidas sobre este parecer, responda a este e-mail`,
      `informando o protocolo ${opts.protocolo}.`,
      ``,
      assinaturaDe(opts.curso),
    ].join("\n"),
    html: shellEmail({
      subtitulo: "Parecer da solicitação",
      corpo,
      curso: opts.curso,
    }),
  });
}

/**
 * Link para (re)definir a senha de um usuário interno. `convite: true` no
 * cadastro feito pelo admin (primeira senha); false no "esqueci minha senha".
 */
export async function enviarLinkSenha(opts: {
  para: string;
  nome: string;
  url: string;
  convite: boolean;
}) {
  const titulo = opts.convite ? "Defina sua senha de acesso" : "Redefinição de senha";
  const intro = opts.convite
    ? "uma conta foi criada para você no FAC (Ferramentas de Apoio à Coordenação — UFSJ Campus Alto Paraopeba). Use o botão abaixo para definir sua senha e acessar o sistema."
    : "recebemos um pedido para redefinir sua senha de acesso ao FAC. Use o botão abaixo para escolher uma nova senha.";
  const validade = opts.convite
    ? `O link expira em <strong style="color:#373435;">24 horas</strong>. Depois desse prazo, use "Esqueci minha senha" na página de login.`
    : `O link expira em <strong style="color:#373435;">1 hora</strong>. Se você não pediu a redefinição, ignore este e-mail — sua senha atual continua valendo.`;

  const corpo = `
<tr><td style="padding:36px 32px 8px;">
<h1 style="margin:0;font-family:${FONTE};font-size:20px;font-weight:700;color:#373435;">${titulo}</h1>
<p style="margin:12px 0 0;font-family:${FONTE};font-size:15px;line-height:1.6;color:#514e4f;">
${esc(opts.nome)}, ${intro}
</p>
</td></tr>

<tr><td style="padding:28px 32px 4px;" align="center">
${botaoEmail(opts.convite ? "Definir senha" : "Redefinir senha", opts.url)}
${linkCruEmail(opts.url)}
</td></tr>

<tr><td style="padding:20px 32px 8px;">
<p style="margin:0;font-family:${FONTE};font-size:13px;line-height:1.6;color:#5c595a;">
${validade}
</p>
</td></tr>`;

  await enviar({
    from: remetenteDe(),
    to: opts.para,
    subject: opts.convite
      ? "Acesso ao FAC — defina sua senha"
      : "Redefinição de senha — FAC",
    text: [
      `${opts.nome},`,
      ``,
      ...(opts.convite
        ? [
            `Uma conta foi criada para você no FAC (Ferramentas de Apoio à`,
            `Coordenação — UFSJ Campus Alto Paraopeba). Defina sua senha no link:`,
          ]
        : [`Para redefinir sua senha de acesso ao FAC, use o link abaixo:`]),
      ``,
      opts.url,
      ``,
      opts.convite
        ? `O link expira em 24 horas. Depois, use "Esqueci minha senha" na página de login.`
        : `O link expira em 1 hora. Se você não pediu a redefinição, ignore este e-mail.`,
      ``,
      ASSINATURA,
    ].join("\n"),
    html: shellEmail({
      subtitulo: opts.convite ? "Acesso ao FAC" : "Redefinição de senha",
      corpo,
    }),
  });
}

/** Cartão de uma disciplina no email de plano de ensino: nome + botão do link. */
function cartaoDisciplinaLink(disciplina: string, url: string) {
  return `
<tr><td style="padding:16px 32px 0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f4f4;border:1px solid #e7e2e2;border-radius:12px;">
<tr><td style="padding:20px;" align="center">
<div style="font-family:${FONTE};font-size:15px;font-weight:700;line-height:1.5;color:#373435;margin-bottom:14px;">${esc(disciplina)}</div>
${botaoEmail("Preencher plano de ensino", url)}
<p style="margin:12px 0 0;font-family:${FONTE};font-size:11px;line-height:1.5;color:#727376;">
<a href="${esc(url)}" style="color:#c2393e;word-break:break-all;">${esc(url)}</a>
</p>
</td></tr>
</table>
</td></tr>`;
}

/**
 * Convite para o preenchimento dos planos de ensino. Um docente recebe UM
 * email por semestre com todas as suas disciplinas. Com mais de uma, o email
 * lista as disciplinas e traz um único botão — o link da primeira em ordem
 * alfabética —, já que de dentro do editor o docente navega entre os planos.
 */
export async function enviarLinkEdicao(opts: {
  para: string;
  nomeProfessor: string;
  semestre: string;
  /** Uma entrada por oferta do docente no semestre, cada qual com seu link. */
  disciplinas: { disciplina: string; url: string }[];
  /** Curso das disciplinas: personaliza cabeçalho/assinatura e o reply-to. */
  curso?: CursoEmail;
}) {
  if (opts.disciplinas.length === 0) return;
  const varias = opts.disciplinas.length > 1;
  const disciplinas = [...opts.disciplinas].sort((a, b) =>
    a.disciplina.localeCompare(b.disciplina, "pt-BR"),
  );
  // Com várias disciplinas, o botão único aponta para o plano da primeira em
  // ordem alfabética: o editor tem seletor para as demais.
  const url = disciplinas[0].url;

  const corpo = `
<tr><td style="padding:36px 32px 8px;">
<h1 style="margin:0;font-family:${FONTE};font-size:20px;font-weight:700;color:#373435;">${
    varias ? "Planos de ensino a preencher" : "Plano de ensino a preencher"
  }</h1>
<p style="margin:12px 0 0;font-family:${FONTE};font-size:15px;line-height:1.6;color:#514e4f;">
Prezado(a) Prof(a). ${esc(opts.nomeProfessor)}, esperamos que esteja bem! Pedimos por gentileza que preencha ${
    varias
      ? `os planos de ensino das disciplinas abaixo`
      : `o plano de ensino da disciplina abaixo`
  } do semestre ${esc(opts.semestre)}${varias ? "" : ", usando o botão de acesso"}. Caso precise de qualquer apoio durante o preenchimento, basta responder a este email.
</p>
</td></tr>

${
  varias
    ? `${blocoLista(
        "Disciplinas",
        disciplinas.map((d) => d.disciplina),
      )}
<tr><td style="padding:24px 32px 0;" align="center">
${botaoEmail("Preencher plano de ensino", url)}
<p style="margin:12px 0 0;font-family:${FONTE};font-size:11px;line-height:1.5;color:#727376;">
<a href="${esc(url)}" style="color:#c2393e;word-break:break-all;">${esc(url)}</a>
</p>
</td></tr>`
    : cartaoDisciplinaLink(disciplinas[0].disciplina, url)
}

<tr><td style="padding:20px 32px 8px;">
<p style="margin:0;font-family:${FONTE};font-size:13px;line-height:1.6;color:#5c595a;">
${
  varias
    ? "Este link leva à página de edição dos planos de ensino destas disciplinas e expira automaticamente."
    : "O link expira automaticamente."
}
</p>
<p style="margin:14px 0 0;font-family:${FONTE};font-size:15px;line-height:1.6;color:#514e4f;">
Agradecemos imensamente pela sua contribuição com o curso. Seu trabalho é fundamental para a nossa formação!
</p>
</td></tr>`;

  const subject = varias
    ? `Planos de Ensino ${opts.semestre} — ${disciplinas.length} disciplinas`
    : `Plano de Ensino ${opts.semestre} — ${disciplinas[0].disciplina}`;

  await enviar({
    from: remetenteDe(opts.curso),
    to: opts.para,
    replyTo: opts.curso?.emailCoordenacao ?? undefined,
    subject,
    text: [
      `Prezado(a) Prof(a). ${opts.nomeProfessor},`,
      ``,
      `Esperamos que esteja bem! Pedimos por gentileza que preencha`,
      varias
        ? `os planos de ensino das disciplinas abaixo`
        : `o plano de ensino da disciplina abaixo`,
      `do semestre ${opts.semestre}:`,
      ``,
      ...(varias
        ? [
            ...disciplinas.map((d) => `- ${d.disciplina}`),
            ``,
            url,
            ``,
            `Este link leva à página de edição dos planos de ensino destas`,
            `disciplinas e expira automaticamente.`,
          ]
        : [
            `- ${disciplinas[0].disciplina}`,
            ``,
            url,
            ``,
            `O link expira automaticamente.`,
          ]),
      ``,
      `Caso precise de apoio, basta responder a este e-mail.`,
      ``,
      `Agradecemos imensamente pela sua contribuição com o curso.`,
      ``,
      assinaturaDe(opts.curso),
    ].join("\n"),
    html: shellEmail({
      subtitulo: varias ? "Planos de Ensino" : "Plano de Ensino",
      corpo,
      curso: opts.curso,
    }),
  });
}

/**
 * Lembrete de preenchimento: o docente já recebeu o link, mas ainda não
 * submeteu o plano. Um email por docente, com todas as disciplinas pendentes e
 * o link de preenchimento de novo (mesmo formato do convite original).
 */
export async function enviarLembretePreenchimento(opts: {
  para: string;
  nomeProfessor: string;
  semestre: string;
  disciplinas: { disciplina: string; url: string }[];
  curso?: CursoEmail;
}) {
  if (opts.disciplinas.length === 0) return;
  const varias = opts.disciplinas.length > 1;
  const disciplinas = [...opts.disciplinas].sort((a, b) =>
    a.disciplina.localeCompare(b.disciplina, "pt-BR"),
  );
  const url = disciplinas[0].url;

  const corpo = `
<tr><td style="padding:36px 32px 8px;">
<h1 style="margin:0;font-family:${FONTE};font-size:20px;font-weight:700;color:#373435;">Lembrete: ${
    varias ? "planos de ensino pendentes" : "plano de ensino pendente"
  }</h1>
<p style="margin:12px 0 0;font-family:${FONTE};font-size:15px;line-height:1.6;color:#514e4f;">
Prezado(a) Prof(a). ${esc(opts.nomeProfessor)}, lembramos que ${
    varias
      ? `os planos de ensino das disciplinas abaixo`
      : `o plano de ensino da disciplina abaixo`
  } do semestre ${esc(opts.semestre)} ainda ${
    varias ? "estão pendentes" : "está pendente"
  } de submissão. Para sua comodidade, segue novamente o link de preenchimento. Caso precise de apoio, basta responder a este email.
</p>
</td></tr>

${
  varias
    ? `${blocoLista(
        "Disciplinas",
        disciplinas.map((d) => d.disciplina),
      )}
<tr><td style="padding:24px 32px 0;" align="center">
${botaoEmail("Preencher plano de ensino", url)}
<p style="margin:12px 0 0;font-family:${FONTE};font-size:11px;line-height:1.5;color:#727376;">
<a href="${esc(url)}" style="color:#c2393e;word-break:break-all;">${esc(url)}</a>
</p>
</td></tr>`
    : cartaoDisciplinaLink(disciplinas[0].disciplina, url)
}

<tr><td style="padding:20px 32px 8px;">
<p style="margin:0;font-family:${FONTE};font-size:13px;line-height:1.6;color:#5c595a;">
O link expira automaticamente. Se você já concluiu o envio, desconsidere este lembrete.
</p>
<p style="margin:14px 0 0;font-family:${FONTE};font-size:15px;line-height:1.6;color:#514e4f;">
Agradecemos imensamente pela sua contribuição com o curso.
</p>
</td></tr>`;

  await enviar({
    from: remetenteDe(opts.curso),
    to: opts.para,
    replyTo: opts.curso?.emailCoordenacao ?? undefined,
    subject: varias
      ? `Lembrete: Planos de Ensino ${opts.semestre} — ${disciplinas.length} disciplinas`
      : `Lembrete: Plano de Ensino ${opts.semestre} — ${disciplinas[0].disciplina}`,
    text: [
      `Prezado(a) Prof(a). ${opts.nomeProfessor},`,
      ``,
      `Lembramos que ${
        varias
          ? `os planos de ensino das disciplinas abaixo`
          : `o plano de ensino da disciplina abaixo`
      } do semestre ${opts.semestre} ainda ${
        varias ? "estão pendentes" : "está pendente"
      } de submissão:`,
      ``,
      ...disciplinas.map((d) => `- ${d.disciplina}`),
      ``,
      `Link de preenchimento:`,
      url,
      ``,
      `O link expira automaticamente. Se você já concluiu o envio, desconsidere`,
      `este lembrete. Caso precise de apoio, basta responder a este e-mail.`,
      ``,
      assinaturaDe(opts.curso),
    ].join("\n"),
    html: shellEmail({
      subtitulo: varias ? "Planos de Ensino" : "Plano de Ensino",
      corpo,
      curso: opts.curso,
    }),
  });
}

/**
 * Devolução de um plano de ensino para ajustes: a coordenação revisou e pediu
 * correções (parecer), reabrindo a edição pelo mesmo link. Ao reenviar, o plano
 * volta para a fila de revisão.
 */
export async function enviarPlanoDevolvido(opts: {
  para: string;
  nomeProfessor: string;
  disciplina: string;
  semestre: string;
  /** Parecer do revisor com o que precisa ser corrigido. */
  parecer: string;
  /** Link (reaberto) de edição do plano. */
  url: string;
  /** Curso da disciplina: personaliza cabeçalho/assinatura e o reply-to. */
  curso?: CursoEmail;
}) {
  const corpo = `
<tr><td style="padding:36px 32px 8px;">
<div style="display:inline-block;font-family:${FONTE};font-size:12px;font-weight:700;letter-spacing:.5px;text-transform:uppercase;color:#9a6b00;background:#fef7e6;border:1px solid #f2df9f;border-radius:20px;padding:6px 14px;">Ajustes solicitados</div>
<h1 style="margin:16px 0 0;font-family:${FONTE};font-size:20px;font-weight:700;color:#373435;">Seu plano de ensino precisa de ajustes</h1>
<p style="margin:12px 0 0;font-family:${FONTE};font-size:15px;line-height:1.6;color:#514e4f;">
Prezado(a) Prof(a). ${esc(opts.nomeProfessor)}, muito obrigado por enviar o plano de ensino da disciplina <strong style="color:#373435;">${esc(opts.disciplina)}</strong> (${esc(opts.semestre)}). Ao analisá-lo, a coordenação sugeriu alguns ajustes, descritos abaixo. O plano foi reaberto para edição: quando puder, faça os ajustes indicados e reenvie pelo mesmo link. Agradecemos a sua atenção e a sua colaboração!
</p>
</td></tr>
${blocoTexto("Parecer da coordenação", opts.parecer)}

<tr><td style="padding:28px 32px 4px;" align="center">
${botaoEmail("Revisar plano de ensino", opts.url)}
${linkCruEmail(opts.url)}
</td></tr>

<tr><td style="padding:20px 32px 8px;">
<p style="margin:0;font-family:${FONTE};font-size:13px;line-height:1.6;color:#5c595a;">
Após corrigir, use o botão "Enviar à coordenação" na página do plano. Ele voltará para a fila de análise.
</p>
</td></tr>`;

  await enviar({
    from: remetenteDe(opts.curso),
    to: opts.para,
    replyTo: opts.curso?.emailCoordenacao ?? undefined,
    subject: `Plano de Ensino ${opts.semestre} — ajustes solicitados (${opts.disciplina})`,
    text: [
      `Prezado(a) Prof(a). ${opts.nomeProfessor},`,
      ``,
      `Muito obrigado por enviar o plano de ensino da disciplina ${opts.disciplina}`,
      `(${opts.semestre}). Ao analisá-lo, a coordenação sugeriu alguns ajustes.`,
      `O plano foi reaberto para edição. Agradecemos a sua colaboração!`,
      ``,
      `Parecer da coordenação:`,
      opts.parecer,
      ``,
      `Corrija os pontos indicados e reenvie pelo link:`,
      opts.url,
      ``,
      `Após corrigir, use "Enviar à coordenação" na página do plano — ele`,
      `voltará para a fila de análise.`,
      ``,
      assinaturaDe(opts.curso),
    ].join("\n"),
    html: shellEmail({
      subtitulo: "Plano de Ensino — ajustes solicitados",
      corpo,
      curso: opts.curso,
    }),
  });
}

/**
 * Aviso de que a coordenação validou o plano de ensino, com o PDF do plano
 * validado em anexo. O anexo é a versão PRELIMINAR de propósito: ela traz a
 * tarja com o histórico completo do trâmite (submissões, devoluções e a
 * validação), que é o que interessa ao docente conferir. A versão oficial, sem
 * tarja, fica com a coordenação para a coleta de assinaturas.
 */
export async function enviarPlanoValidado(opts: {
  para: string;
  nomeProfessor: string;
  disciplina: string;
  semestre: string;
  /** PDF preliminar (com a tarja do histórico) anexado ao email. */
  pdf: Buffer;
  /** Nome com que o anexo chega ao docente. */
  nomeArquivo: string;
  /** Curso da disciplina: personaliza cabeçalho/assinatura e o reply-to. */
  curso?: CursoEmail;
}) {
  const corpo = `
<tr><td style="padding:36px 32px 8px;">
<div style="display:inline-block;font-family:${FONTE};font-size:12px;font-weight:700;letter-spacing:.5px;text-transform:uppercase;color:#146c43;background:#e8f6ee;border:1px solid #b7e0c8;border-radius:20px;padding:6px 14px;">Plano validado</div>
<h1 style="margin:16px 0 0;font-family:${FONTE};font-size:20px;font-weight:700;color:#373435;">Seu plano de ensino foi validado</h1>
<p style="margin:12px 0 0;font-family:${FONTE};font-size:15px;line-height:1.6;color:#514e4f;">
Prezado(a) Prof(a). ${esc(opts.nomeProfessor)}, temos o prazer de informar que a coordenação validou o plano de ensino da disciplina <strong style="color:#373435;">${esc(opts.disciplina)}</strong> (${esc(opts.semestre)}). Segue em anexo o PDF do plano validado, com o histórico completo do trâmite. Muito obrigado pela sua contribuição com o curso!
</p>
</td></tr>

<tr><td style="padding:20px 32px 8px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f4f4;border:1px solid #e7e2e2;border-radius:12px;">
<tr><td style="padding:14px 18px;font-family:${FONTE};font-size:14px;line-height:1.5;color:#373435;">
<span style="font-weight:700;">Anexo:</span> ${esc(opts.nomeArquivo)}
</td></tr>
</table>
</td></tr>

<tr><td style="padding:16px 32px 8px;">
<p style="margin:0;font-family:${FONTE};font-size:13px;line-height:1.6;color:#5c595a;">
Não é preciso fazer nada: o plano está encerrado para edição e a coordenação segue com a coleta de assinaturas.
</p>
</td></tr>`;

  await enviar({
    from: remetenteDe(opts.curso),
    to: opts.para,
    replyTo: opts.curso?.emailCoordenacao ?? undefined,
    subject: `Plano de Ensino ${opts.semestre} — validado (${opts.disciplina})`,
    text: [
      `Prezado(a) Prof(a). ${opts.nomeProfessor},`,
      ``,
      `Temos o prazer de informar que a coordenação validou o plano de ensino`,
      `da disciplina ${opts.disciplina} (${opts.semestre}). Segue em anexo o PDF`,
      `do plano validado, com o histórico completo do trâmite.`,
      `Muito obrigado pela sua contribuição com o curso!`,
      ``,
      `Anexo: ${opts.nomeArquivo}`,
      ``,
      `Não é preciso fazer nada: o plano está encerrado para edição e a`,
      `coordenação segue com a coleta de assinaturas.`,
      ``,
      assinaturaDe(opts.curso),
    ].join("\n"),
    html: shellEmail({
      subtitulo: "Plano de Ensino — validado",
      corpo,
      curso: opts.curso,
    }),
    attachments: [
      {
        filename: opts.nomeArquivo,
        content: opts.pdf,
        contentType: "application/pdf",
      },
    ],
  });
}

/** Código de 6 dígitos que verifica o email de quem pede uma conta no FAC. */
export async function enviarCodigoCadastro(opts: {
  para: string;
  codigo: string;
}) {
  const corpo = `
<tr><td style="padding:36px 32px 8px;">
<h1 style="margin:0;font-family:${FONTE};font-size:20px;font-weight:700;color:#373435;">Confirme seu e-mail</h1>
<p style="margin:12px 0 0;font-family:${FONTE};font-size:15px;line-height:1.6;color:#514e4f;">
Use o código abaixo no formulário de solicitação de cadastro no FAC para continuar.
</p>
</td></tr>

<tr><td style="padding:24px 32px 8px;" align="center">
<div style="font-family:${FONTE};font-size:11px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#727376;margin-bottom:12px;">Seu código de verificação</div>
<div style="display:inline-block;background:#f7f4f4;border:1px solid #dbd6d6;border-radius:12px;padding:18px 24px;font-family:'Courier New',Courier,monospace;font-size:34px;font-weight:700;letter-spacing:14px;text-indent:14px;color:#373435;white-space:nowrap;">${esc(opts.codigo)}</div>
</td></tr>

<tr><td style="padding:20px 32px 8px;" align="center">
<p style="margin:0;font-family:${FONTE};font-size:13px;line-height:1.5;color:#5c595a;">
O código expira em <strong style="color:#373435;">15 minutos</strong>.
</p>
</td></tr>

<tr><td style="padding:20px 32px 0;">
<p style="margin:0;font-family:${FONTE};font-size:12px;line-height:1.6;color:#727376;">
Se você não solicitou este código, ignore este e-mail.
</p>
</td></tr>`;

  await enviar({
    from: remetenteDe(),
    to: opts.para,
    subject: `Código de verificação: ${opts.codigo} — Cadastro no FAC`,
    text: [
      `Seu código de verificação é: ${opts.codigo}`,
      ``,
      `Digite-o no formulário de solicitação de cadastro no FAC para continuar.`,
      `O código expira em 15 minutos.`,
      ``,
      `Se você não solicitou este código, ignore este e-mail.`,
      ``,
      ASSINATURA,
    ].join("\n"),
    html: shellEmail({ subtitulo: "Solicitação de cadastro", corpo }),
  });
}

/** Aviso aos admins de que há uma nova solicitação de cadastro a analisar. */
export async function enviarAvisoSolicitacaoCadastro(opts: {
  para: string[];
  nome: string;
  email: string;
  tipoConta: string;
  url: string;
}) {
  if (opts.para.length === 0) return;
  const corpo = `
<tr><td style="padding:36px 32px 8px;">
<h1 style="margin:0;font-family:${FONTE};font-size:20px;font-weight:700;color:#373435;">Nova solicitação de cadastro</h1>
<p style="margin:12px 0 0;font-family:${FONTE};font-size:15px;line-height:1.6;color:#514e4f;">
Há uma nova solicitação de conta no FAC aguardando análise.
</p>
</td></tr>

<tr><td style="padding:24px 32px 4px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f4f4;border:1px solid #e7e2e2;border-radius:12px;">
<tr><td style="padding:6px 20px 14px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:8px;">
${linhaDado("Nome", opts.nome)}
${linhaDado("E-mail", opts.email)}
${linhaDado("Tipo de conta", opts.tipoConta)}
</table>
</td></tr>
</table>
</td></tr>

<tr><td style="padding:28px 32px 4px;" align="center">
${botaoEmail("Analisar solicitação", opts.url)}
${linkCruEmail(opts.url)}
</td></tr>`;

  await enviar({
    from: remetenteDe(),
    // Cópia oculta: um admin não precisa ver os endereços dos demais.
    to: FROM_ADDRESS,
    bcc: opts.para,
    subject: `Nova solicitação de cadastro no FAC — ${opts.nome}`,
    text: [
      `Há uma nova solicitação de conta no FAC aguardando análise.`,
      ``,
      `Nome: ${opts.nome}`,
      `E-mail: ${opts.email}`,
      `Tipo de conta: ${opts.tipoConta}`,
      ``,
      `Analise em: ${opts.url}`,
      ``,
      ASSINATURA,
    ].join("\n"),
    html: shellEmail({ subtitulo: "Solicitação de cadastro", corpo }),
  });
}

/** Confirmação, para quem pediu a conta, de que a solicitação foi recebida. */
export async function enviarConfirmacaoSolicitacaoCadastro(opts: {
  para: string;
  nome: string;
  tipoConta: string;
}) {
  const corpo = `
<tr><td style="padding:36px 32px 8px;">
<div style="display:inline-block;font-family:${FONTE};font-size:12px;font-weight:700;letter-spacing:.5px;text-transform:uppercase;color:#0f7a43;background:#e7f6ee;border-radius:20px;padding:6px 14px;">✓ Solicitação recebida</div>
<h1 style="margin:16px 0 0;font-family:${FONTE};font-size:20px;font-weight:700;color:#373435;">Recebemos sua solicitação de cadastro</h1>
<p style="margin:12px 0 0;font-family:${FONTE};font-size:15px;line-height:1.6;color:#514e4f;">
${esc(opts.nome)}, sua solicitação de cadastro no FAC (Ferramentas de Apoio à Coordenação) foi enviada com sucesso e será analisada pela equipe o mais breve possível.
</p>
</td></tr>

<tr><td style="padding:24px 32px 4px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f4f4;border:1px solid #e7e2e2;border-radius:12px;">
<tr><td style="padding:6px 20px 14px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:8px;">
${linhaDado("Nome", opts.nome)}
${linhaDado("E-mail", opts.para)}
${linhaDado("Tipo de conta", opts.tipoConta)}
</table>
</td></tr>
</table>
</td></tr>

<tr><td style="padding:20px 32px 8px;">
<div style="font-family:${FONTE};font-size:13px;font-weight:700;letter-spacing:.4px;text-transform:uppercase;color:#727376;">Próximos passos</div>
<p style="margin:10px 0 0;font-family:${FONTE};font-size:14px;line-height:1.6;color:#514e4f;">
Se a solicitação for aceita, você receberá <strong style="color:#373435;">neste mesmo email</strong> um link para definir sua senha de acesso. Você não precisa fazer mais nada agora.
</p>
<p style="margin:14px 0 0;font-family:${FONTE};font-size:12px;line-height:1.6;color:#727376;">
Se você não fez esta solicitação, ignore este e-mail.
</p>
</td></tr>`;

  await enviar({
    from: remetenteDe(),
    to: opts.para,
    subject: "Solicitação de cadastro recebida — FAC",
    text: [
      `${opts.nome},`,
      ``,
      `Sua solicitação de cadastro no FAC (Ferramentas de Apoio à Coordenação)`,
      `foi enviada com sucesso e será analisada pela equipe o mais breve possível.`,
      ``,
      `Nome: ${opts.nome}`,
      `E-mail: ${opts.para}`,
      `Tipo de conta: ${opts.tipoConta}`,
      ``,
      `Se a solicitação for aceita, você receberá neste mesmo e-mail um link para`,
      `definir sua senha de acesso. Você não precisa fazer mais nada agora.`,
      ``,
      `Se você não fez esta solicitação, ignore este e-mail.`,
      ``,
      ASSINATURA,
    ].join("\n"),
    html: shellEmail({ subtitulo: "Solicitação de cadastro", corpo }),
  });
}

/**
 * Aviso de atribuição de análise: a coordenação entregou a um membro do
 * colegiado (ou a um coordenador) a análise de planos de ensino do semestre.
 * O link leva a /revisar-planos-ensino no semestre dos planos; quem ainda não
 * está logado passa pelo login e é devolvido a essa página.
 */
export async function enviarRevisaoAtribuida(opts: {
  para: string;
  nome: string;
  semestre: string;
  /** Disciplinas cujos planos foram atribuídos a esta pessoa agora. */
  disciplinas: string[];
  /** Link direto para a área de análise, já no semestre dos planos. */
  url: string;
  curso?: CursoEmail;
}) {
  const varias = opts.disciplinas.length > 1;
  const corpo = `
<tr><td style="padding:36px 32px 8px;">
<div style="display:inline-block;font-family:${FONTE};font-size:12px;font-weight:700;letter-spacing:.5px;text-transform:uppercase;color:#9a6b00;background:#fef7e6;border:1px solid #f2df9f;border-radius:20px;padding:6px 14px;">Análise atribuída</div>
<h1 style="margin:16px 0 0;font-family:${FONTE};font-size:20px;font-weight:700;color:#373435;">${varias ? "Planos de ensino aguardam a sua análise" : "Um plano de ensino aguarda a sua análise"}</h1>
<p style="margin:12px 0 0;font-family:${FONTE};font-size:15px;line-height:1.6;color:#514e4f;">
Prezado(a) ${esc(opts.nome)}, a coordenação atribuiu a você a análise ${varias ? "dos planos de ensino das disciplinas abaixo" : "do plano de ensino da disciplina abaixo"} (${esc(opts.semestre)}). Pelo FAC você poderá devolvê-${varias ? "los" : "lo"} ao docente com um parecer ou marcá-${varias ? "los" : "lo"} como ${varias ? "válidos" : "válido"}.
</p>
</td></tr>
${blocoLista(varias ? "Planos atribuídos" : "Plano atribuído", opts.disciplinas)}

<tr><td style="padding:28px 32px 4px;" align="center">
${botaoEmail("Analisar planos de ensino", opts.url)}
${linkCruEmail(opts.url)}
</td></tr>

<tr><td style="padding:20px 32px 8px;">
<p style="margin:0;font-family:${FONTE};font-size:13px;line-height:1.6;color:#5c595a;">
Se você ainda não estiver conectado ao FAC, será pedido o login e, em seguida, você será levado à página de análise.
</p>
</td></tr>`;

  await enviar({
    from: remetenteDe(opts.curso),
    to: opts.para,
    replyTo: opts.curso?.emailCoordenacao ?? undefined,
    subject: `Análise de Planos de Ensino ${opts.semestre} — ${
      varias ? `${opts.disciplinas.length} planos` : opts.disciplinas[0]
    }`,
    text: [
      `Prezado(a) ${opts.nome},`,
      ``,
      `A coordenação atribuiu a você a análise ${
        varias ? "dos planos de ensino das disciplinas abaixo" : "do plano de ensino da disciplina abaixo"
      } (${opts.semestre}):`,
      ``,
      ...opts.disciplinas.map((d) => `- ${d}`),
      ``,
      `Acesse a área de análise do FAC:`,
      opts.url,
      ``,
      `Se você ainda não estiver conectado, será pedido o login e, em seguida,`,
      `você será levado à página de análise.`,
      ``,
      assinaturaDe(opts.curso),
    ].join("\n"),
    html: shellEmail({ subtitulo: "Análise atribuída", corpo, curso: opts.curso }),
  });
}
