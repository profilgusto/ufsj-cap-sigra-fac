import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReferenciaBibliografica } from "@/db/schema";
import { formatarCarimbo } from "@/lib/carimbo";

/**
 * Monta o HTML do plano de ensino replicando o template oficial do curso
 * (_references/template_plano-de-ensino.pdf): tabela com bordas finas,
 * cabeçalhos de seção centralizados em negrito e bloco de assinaturas.
 */

export type DadosPlano = {
  // fixos (PPC)
  disciplina: string;
  periodo: string;
  curriculo: string;
  unidadeAcademica: string;
  grau: string;
  preRequisito: string;
  correquisito: string;
  chTotal: number;
  chTeorica: number | null;
  chPratica: number | null;
  ementa: string;
  objetivos: string;
  bibliografiaBasica: ReferenciaBibliografica[];
  bibliografiaComplementar: ReferenciaBibliografica[];
  // variáveis (professor — HTML já sanitizado)
  /**
   * Só para cursos que usam a seção (ver `lib/competencias.ts`); ausente nos
   * demais, o que também mantém inalterados os snapshots de PDFs já gerados.
   */
  competenciasHabilidades?: string;
  conteudoProgramatico: string;
  metodologiaEnsino: string;
  controleFreqAvaliacao: string;
  // especiais
  docentes: string[];
  ano: number;
  semestre: number;
  // branding do curso (ver tabela `curso`)
  curso: {
    nome: string;
    /** Cabeçalho em caixa alta, ex.: "COORDENADORIA DO CURSO DE …". */
    nomeCoordenadoria: string;
    /** Assinatura; null = linha de assinatura sem nome. */
    nomeCoordenador: string | null;
  };
};

function esc(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function logoSvg(): string {
  try {
    return readFileSync(join(process.cwd(), "public", "logo-ufsj.svg"), "utf8");
  } catch {
    return "";
  }
}

function bibliografiaHtml(refs: ReferenciaBibliografica[]): string {
  const itens = [...refs]
    .sort((a, b) => a.ordem - b.ordem)
    .map((r) => {
      const seg = r.segmentos
        .map((s) => {
          let t = esc(s.texto);
          if (s.bold) t = `<b>${t}</b>`;
          if (s.italic) t = `<i>${t}</i>`;
          return t;
        })
        .join("");
      return `<li>${seg}</li>`;
    })
    .join("\n");
  return `<ol class="bib">${itens}</ol>`;
}

/** Um marco do trâmite do plano, exibido na tarja preliminar. */
export type EventoPlano = {
  /** Rótulo da coluna "Evento" ("1ª submissão", "Plano validado" etc.). */
  evento: string;
  /** Momento do marco, em ISO — o snapshot do PDF é serializado em JSON. */
  data: string;
};

/** Opções de renderização do plano; `preliminar` exibe a tarja de rascunho. */
export type OpcoesPlano = {
  /** Marca d'água/faixa "PLANO DE ENSINO PRELIMINAR" no topo (antes de finalizado). */
  preliminar?: boolean;
  /** Momento mostrado na tarja preliminar; por padrão, o da renderização. */
  geradoEm?: Date;
  /** Marcos do trâmite, em ordem cronológica; vira a tabela dentro da tarja. */
  historico?: EventoPlano[];
};

function tabelaHistorico(historico: EventoPlano[]): string {
  if (historico.length === 0) return "";
  const linhas = historico
    .map(
      (e) =>
        `<tr><td>${esc(e.evento)}</td><td>${esc(
          formatarCarimbo(new Date(e.data)),
        )}</td></tr>`,
    )
    .join("");
  return `<div class="titulo-historico">Histórico de submissões</div>
  <table class="historico">
    <tr><th>Evento</th><th>Data</th></tr>
    ${linhas}
  </table>`;
}

/**
 * Data da aprovação do plano ("Plano aprovado" no trâmite), no formato
 * dd/mm/aaaa e no fuso de Brasília, para o campo "Aprovado pelo Colegiado em".
 * Só vale para o PDF oficial: enquanto o plano é preliminar o campo fica em
 * branco, para preenchimento manual. Vale a aprovação mais recente; planos
 * oficiais anteriores à etapa de aprovação (sem esse marco) caem na validação.
 */
function dataAprovacaoColegiado(opts: OpcoesPlano): string | null {
  if (opts.preliminar) return null;
  const marcos = [...(opts.historico ?? [])].reverse();
  const validado =
    marcos.find((e) => e.evento === "Plano aprovado") ??
    marcos.find((e) => e.evento === "Plano validado");
  if (!validado) return null;
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(validado.data));
}

export function montarHtmlPlano(d: DadosPlano, opts: OpcoesPlano = {}): string {
  const aprovadoEm = dataAprovacaoColegiado(opts);
  // O carimbo na tarja distingue duas cópias preliminares do mesmo plano: sem
  // ele, uma prévia antiga impressa é indistinguível da versão atual; a tabela
  // ao lado resume em que ponto do trâmite essa cópia foi tirada.
  const faixaPreliminar = opts.preliminar
    ? `<div class="faixa-preliminar">
    <div class="titulo">PLANO DE ENSINO PRELIMINAR</div>
    <div class="gerado-em">PDF gerado em ${esc(
      formatarCarimbo(opts.geradoEm ?? new Date()),
    )}</div>
    ${tabelaHistorico(opts.historico ?? [])}
  </div>`
    : "";
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    font-family: Calibri, Carlito, Helvetica, Arial, sans-serif;
    font-size: 10.5pt;
    color: #000;
    /* Palavras/URLs sem espaço não podem alargar a tabela nem estourar a página. */
    overflow-wrap: anywhere;
  }
  .faixa-preliminar {
    background: #c2393e;
    color: #fff;
    text-align: center;
    padding: 5pt 4pt;
    margin-bottom: 6pt;
    border-radius: 2pt;
  }
  .faixa-preliminar .titulo {
    font-weight: bold;
    letter-spacing: 2pt;
    text-transform: uppercase;
    font-size: 11pt;
  }
  /* O carimbo e o histórico ficam em caixa normal e sem o espaçamento largo do
     título, para caberem na largura útil da página. */
  .faixa-preliminar .gerado-em { font-size: 9.5pt; }
  /* Nomeia a tabela logo abaixo, para o leitor não confundir os marcos do
     trâmite com o carimbo de geração. */
  .faixa-preliminar .titulo-historico {
    font-size: 9.5pt;
    font-weight: bold;
    margin-top: 4pt;
  }
  /* Tabela estreita e centralizada: é um resumo do trâmite, não deve competir
     com o plano em si. As bordas claras separam as linhas sem virar grade. */
  .faixa-preliminar table.historico {
    margin: 3pt auto 0;
    border-collapse: collapse;
    font-size: 8.5pt;
    text-align: left;
  }
  .faixa-preliminar table.historico th,
  .faixa-preliminar table.historico td {
    border-top: 0.5pt solid rgba(255, 255, 255, 0.45);
    padding: 1pt 8pt;
  }
  .faixa-preliminar table.historico th { font-weight: bold; border-top: 0; }
  table.plano { width: 100%; border-collapse: collapse; }
  table.plano td {
    border: 0.75pt solid #000;
    padding: 2pt 4pt;
    vertical-align: top;
  }
  .rotulo { font-weight: bold; }
  /* Células rótulo/valor da linha de C.H.: rótulo no canto superior esquerdo e
     valor no inferior direito. Cabendo tudo numa linha, ficam lado a lado; se o
     valor não couber, desce para a linha de baixo. Como as células da linha têm
     a mesma altura, as que ficaram com uma linha só também alinham o valor
     embaixo. (O worker roda sem JS, então é só CSS: o "height: 1px" na célula é
     o truque que permite ao .campo-box ocupar 100% da altura da linha.) */
  td.campo { height: 1px; }
  .campo-box {
    display: flex;
    flex-wrap: wrap;
    column-gap: 4pt;
    height: 100%;
  }
  /* Rótulo e valor nunca se partem no meio da palavra: overflow-wrap: normal
     anula o anywhere do body, que deixava a coluna encolher até quebrar
     Bacharelado em Bacharelad/o. A coluna passa a ter a largura do valor. */
  .campo-box .rotulo,
  .campo-box .valor { white-space: nowrap; overflow-wrap: normal; }
  .campo-box .rotulo { align-self: flex-start; }
  .campo-box .valor { align-self: flex-end; margin-left: auto; text-align: right; }
  .secao {
    font-weight: bold;
    text-align: center;
  }
  .cabecalho {
    font-weight: bold;
    text-align: center;
    font-size: 11pt;
  }
  .logo-cell { width: 24%; text-align: center; padding: 4pt; }
  .logo-cell svg { width: 100%; height: auto; }
  .conteudo { text-align: justify; min-height: 28pt; }
  .conteudo p { margin: 0 0 4pt 0; }
  /* O botão "H1" do editor grava <h3> (e "H2", <h4>). Como o reset global zera
     as margens, o título colava no parágrafo anterior; um respiro acima o
     separa do conteúdo que vem antes — desnecessário quando abre a seção. */
  .conteudo h3 { margin: 8pt 0 4pt; }
  .conteudo h3:first-child { margin-top: 0; }
  .conteudo ol, .conteudo ul { margin: 0 0 4pt 18pt; }
  /* Os marcadores por nível espelham o editor (ver .editor-rico em
     globals.css): sem isso o navegador repetia "1., 2., 3." nos subitens, que
     o professor vê como "a., b., c." ao redigir. */
  .conteudo ul { list-style: disc; }
  .conteudo ul ul { list-style: circle; }
  .conteudo ul ul ul { list-style: square; }
  .conteudo ol { list-style: decimal; }
  .conteudo ol ol { list-style: lower-alpha; }
  .conteudo ol ol ol { list-style: lower-roman; }
  .conteudo :is(ol, ul) :is(ol, ul) { margin-bottom: 0; }
  /* Um respiro acima e abaixo evita que a grade encoste no texto ao redor. */
  .conteudo table { border-collapse: collapse; margin: 8pt auto; }
  .conteudo table td, .conteudo table th {
    border: 0.5pt solid #555; padding: 2pt 4pt;
  }
  /* O <th> vem em negrito por padrão do navegador; o negrito deve refletir só
     a marcação do professor (<strong>), então zeramos o padrão. */
  .conteudo table th { font-weight: normal; }
  ol.bib { margin-left: 14pt; }
  ol.bib li { margin-bottom: 2pt; text-align: justify; }
  /* Quebras de página: o título de seção nunca fica órfão no pé da folha (vai
     junto com o começo do conteúdo), e uma referência não se parte no meio. */
  ol.bib li, .conteudo table tr { break-inside: avoid; }
  /* O bloco de assinaturas é uma unidade: partido entre folhas, a linha do
     coordenador aparece solta no topo da página seguinte. */
  tr.assinaturas { break-inside: avoid; }
  /* Cada campo de assinatura deixa uma área livre acima da linha para o carimbo
     da assinatura eletrônica (sou.gov/gov.br: caixa de ~7 cm x 2 cm com nome,
     data e código de verificação). Nada é impresso nessa área. */
  .assinaturas td { height: 132pt; vertical-align: bottom !important; }
  .linha-assinatura {
    border-top: 0.75pt solid #000;
    margin: 0 12pt;
    padding-top: 2pt;
    text-align: center;
    /* Mesma altura nos dois campos (o do coordenador tem uma linha a mais), para
       as linhas de assinatura ficarem na mesma altura. */
    min-height: 44pt;
  }
  .linha-assinatura .papel { display: block; }
  .aprovado { vertical-align: top !important; }
</style>
</head>
<body>
${faixaPreliminar}
<table class="plano">
  <tr>
    <td class="logo-cell" rowspan="1">${logoSvg()}</td>
    <td class="cabecalho" colspan="5">
      ${esc(d.curso.nomeCoordenadoria)}<br>PLANO DE ENSINO
    </td>
  </tr>
  <tr>
    <td colspan="3"><span class="rotulo">Disciplina:</span> ${esc(d.disciplina)}</td>
    <td colspan="2"><span class="rotulo">Período:</span> ${esc(d.periodo)}</td>
    <td><span class="rotulo">Currículo:</span> ${esc(d.curriculo)}</td>
  </tr>
  <tr>
    <td colspan="3"><span class="rotulo">Docente Responsável:</span> ${esc(d.docentes.join("; "))}</td>
    <td colspan="3"><span class="rotulo">Unidade Acadêmica:</span> ${esc(d.unidadeAcademica)}</td>
  </tr>
  <tr>
    <td colspan="3"><span class="rotulo">Pré-requisito:</span> ${esc(d.preRequisito)}</td>
    <td colspan="3"><span class="rotulo">Correquisito:</span> ${esc(d.correquisito)}</td>
  </tr>
  <tr>
    <td class="campo"><div class="campo-box"><span class="rotulo">C.H. Total:</span><span class="valor">${d.chTotal}</span></div></td>
    <td class="campo"><div class="campo-box"><span class="rotulo">C.H. Prática:</span><span class="valor">${d.chPratica ?? "—"}</span></div></td>
    <td class="campo"><div class="campo-box"><span class="rotulo">C.H. Teórica:</span><span class="valor">${d.chTeorica ?? "—"}</span></div></td>
    <td class="campo"><div class="campo-box"><span class="rotulo">Grau:</span><span class="valor">${esc(d.grau)}</span></div></td>
    <td class="campo"><div class="campo-box"><span class="rotulo">Ano:</span><span class="valor">${d.ano}</span></div></td>
    <td class="campo"><div class="campo-box"><span class="rotulo">Semestre:</span><span class="valor">${d.semestre}º</span></div></td>
  </tr>
  <tr class="secao-linha"><td class="secao" colspan="6">EMENTA</td></tr>
  <tr><td class="conteudo" colspan="6">${esc(d.ementa)}</td></tr>
  <tr class="secao-linha"><td class="secao" colspan="6">OBJETIVOS</td></tr>
  <tr><td class="conteudo" colspan="6">${esc(d.objetivos)}</td></tr>
  ${
    d.competenciasHabilidades === undefined
      ? ""
      : `<tr class="secao-linha"><td class="secao" colspan="6">COMPETÊNCIAS E HABILIDADES</td></tr>
  <tr><td class="conteudo" colspan="6">${d.competenciasHabilidades}</td></tr>`
  }
  <tr class="secao-linha"><td class="secao" colspan="6">CONTEÚDO PROGRAMÁTICO</td></tr>
  <tr><td class="conteudo" colspan="6">${d.conteudoProgramatico}</td></tr>
  <tr class="secao-linha"><td class="secao" colspan="6">METODOLOGIA DE ENSINO</td></tr>
  <tr><td class="conteudo" colspan="6">${d.metodologiaEnsino}</td></tr>
  <tr class="secao-linha"><td class="secao" colspan="6">CONTROLE DE FREQUÊNCIA E CRITÉRIOS DE AVALIAÇÃO</td></tr>
  <tr><td class="conteudo" colspan="6">${d.controleFreqAvaliacao}</td></tr>
  <tr class="secao-linha"><td class="secao" colspan="6">BIBLIOGRAFIA BÁSICA</td></tr>
  <tr><td class="conteudo" colspan="6">${bibliografiaHtml(d.bibliografiaBasica)}</td></tr>
  <tr class="secao-linha"><td class="secao" colspan="6">BIBLIOGRAFIA COMPLEMENTAR</td></tr>
  <tr><td class="conteudo" colspan="6">${bibliografiaHtml(d.bibliografiaComplementar)}</td></tr>
  <tr class="assinaturas">
    <td colspan="3">
      <div class="linha-assinatura">${
        d.docentes.length > 0
          ? `${d.docentes.map((n) => esc(n)).join("<br>")}<br>`
          : ""
      }<span class="papel">Docente Responsável</span></div>
    </td>
    <td colspan="3" class="aprovado">
      <div style="height:100%; display:flex; flex-direction:column; justify-content:space-between;">
        <div>Aprovado pelo Colegiado em ${
          aprovadoEm
            ? `<b>${esc(aprovadoEm)}</b>`
            : "&nbsp;&nbsp;&nbsp;&nbsp;/&nbsp;&nbsp;&nbsp;&nbsp;/"
        }</div>
        <div class="linha-assinatura">${d.curso.nomeCoordenador ? `${esc(d.curso.nomeCoordenador)}<br>` : ""}<span class="papel">Coordenador(a) do Curso de ${esc(d.curso.nome)}</span></div>
      </div>
    </td>
  </tr>
</table>
</body>
</html>`;
}
