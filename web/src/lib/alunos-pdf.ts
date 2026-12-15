/**
 * Extração determinística (sem IA) da "Lista de Email dos Alunos com Vínculo"
 * do SIGAA (Portal do Coordenador). O relatório é uma tabela
 * Matrícula | Discente | Email, com linhas de seção
 * "Ano-Período de Ingresso: AAAA.N" e cabeçalho apenas na primeira página.
 *
 * Estratégia: reconstrói as linhas visuais a partir das coordenadas (x, y)
 * dos fragmentos de texto e classifica por conteúdo — a linha de dados começa
 * com a matrícula (às vezes colada ao nome no mesmo fragmento) e o email
 * começa no fragmento que contém "@" (emendando fragmentos imediatamente
 * adjacentes, pois o PDF às vezes divide o texto). As posições x das colunas
 * variam entre páginas, então nada é ancorado no cabeçalho. Nomes longos
 * ocupam linhas visuais próprias ~5pt acima/abaixo da linha da matrícula
 * (linhas normais distam ~14pt): linhas só-de-nome são costuradas ao registro
 * pela distância vertical. Qualquer linha fora desses padrões vira erro
 * (a sincronização aborta em vez de gravar dado suspeito).
 */
import { formatarNomeProprio } from "./nome.ts";
import { abrirPdf } from "./pdfjs.ts";

export type AlunoExtraido = {
  matricula: string;
  nome: string;
  email: string | null;
  periodoIngresso: string; // "2022.2"
};

type Fragmento = { texto: string; x: number; y: number; largura: number };

const RE_PERIODO = /Ano-Período de Ingresso:\s*(\d{4}\.\d)/;
const RE_EMAIL = /^[^@\s]+@[^@\s]+\.[a-z]+$/;
/** Cabeçalho/rodapé do documento e preâmbulo — fora das linhas de dados. */
const RE_RUIDO =
  /Sistema Integrado de Gestão|^Acadêmicas$|^https?:\/\/|Page \d+ of \d+|^\d+ of \d+(\s|$)|^\d+ de \d+(\s|$)|EMITIDO EM|UNIVERSIDADE FEDERAL|LISTA DE EMAIL|^Curso:|Status dos Alunos|Portal do|^Coordenador$|^Matrícula Discente Email$|NTInf|Copyright|^sigaa\d/i;
/** Total declarado no rodapé do relatório — conferido contra a extração. */
const RE_TOTAL = /^(\d+) discente\(s\) encontrado\(s\)$/;

/** Agrupa os fragmentos da página em linhas visuais (mesmo y ± tolerância). */
function linhasDaPagina(fragmentos: Fragmento[]): Fragmento[][] {
  const linhas: { y: number; itens: Fragmento[] }[] = [];
  for (const f of fragmentos) {
    const linha = linhas.find((l) => Math.abs(l.y - f.y) <= 2);
    if (linha) linha.itens.push(f);
    else linhas.push({ y: f.y, itens: [f] });
  }
  // y cresce de baixo para cima no PDF: ordena do topo para o rodapé.
  return linhas
    .sort((a, b) => b.y - a.y)
    .map((l) => l.itens.sort((a, b) => a.x - b.x));
}

export async function extrairAlunosDoPdf(
  dados: Uint8Array,
): Promise<AlunoExtraido[]> {
  const doc = await abrirPdf(dados);

  const alunos: AlunoExtraido[] = [];
  const problemas: string[] = [];
  let periodo: string | null = null;
  let totalDeclarado: number | null = null;
  /** Distância vertical máxima entre a linha da matrícula e as linhas
   * extras do nome do mesmo registro (linhas distintas distam ~14pt). */
  const MESMO_REGISTRO = 8;
  /** Linha só-de-nome vista antes da linha da matrícula correspondente. */
  let prefixo: { texto: string; y: number } | null = null;
  /** Última linha de dados, para anexar sufixos de nome. */
  let ultimaDados: { y: number; indice: number } | null = null;

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const conteudo = await page.getTextContent();
    const fragmentos: Fragmento[] = [];
    for (const item of conteudo.items) {
      if (!("str" in item) || !item.str.trim()) continue;
      const texto = item.str.trim();
      const x = item.transform[4];
      const y = item.transform[5];
      // Alguns PDFs trazem nome e e-mail no mesmo fragmento: separa o último
      // token com "@" para o restante da lógica tratá-lo como a coluna Email.
      const mJunto = texto.match(/^(.*\S)\s+([^@\s]+@[^@\s]+)$/);
      if (mJunto) {
        fragmentos.push({ texto: mJunto[1], x, y, largura: 0 });
        fragmentos.push({ texto: mJunto[2], x: x + 1, y, largura: 0 });
      } else {
        fragmentos.push({ texto, x, y, largura: item.width });
      }
    }

    for (const itens of linhasDaPagina(fragmentos)) {
      const textoLinha = itens.map((i) => i.texto).join(" ");
      const y = itens[0].y;
      if (RE_RUIDO.test(textoLinha)) continue;
      const mTotal = textoLinha.match(RE_TOTAL);
      if (mTotal) {
        totalDeclarado = Number(mTotal[1]);
        continue;
      }

      const mPeriodo = textoLinha.match(RE_PERIODO);
      if (mPeriodo) {
        periodo = mPeriodo[1];
        continue;
      }

      // Preâmbulo (título/cabeçalho) antes da 1ª seção de período: em alguns
      // PDFs a fonte em versalete sai com glifos embaralhados e não dá para
      // reconhecer por texto. Só linhas que começam com matrícula interessam.
      if (!periodo && !/^\d{6,10}(\s|$)/.test(itens[0].texto)) continue;

      // Linha de dados: começa com a matrícula, às vezes colada ao início do
      // nome no mesmo fragmento ("2022001859 EVA MOREIRA BARBERINO").
      const mDados = itens[0].texto.match(/^(\d{6,10})(?:\s+(\D.*))?$/);
      if (mDados) {
        // O email começa no fragmento com "@", incluindo fragmentos
        // anteriores colados a ele (sem vão horizontal).
        let inicioEmail = itens.findIndex((i) => i.texto.includes("@"));
        while (
          inicioEmail > 1 &&
          itens[inicioEmail - 1].x + itens[inicioEmail - 1].largura >
            itens[inicioEmail].x - 1
        ) {
          inicioEmail--;
        }
        const partesNome = [
          ...(mDados[2] ? [mDados[2]] : []),
          ...itens
            .slice(1, inicioEmail === -1 ? undefined : inicioEmail)
            .map((i) => i.texto),
        ];
        if (prefixo && y - prefixo.y > -MESMO_REGISTRO) {
          // (y decresce ao longo da página; prefixo válido está logo acima)
          partesNome.unshift(prefixo.texto);
          prefixo = null;
        } else if (prefixo) {
          problemas.push(`pág ${p}: linha órfã: ${prefixo.texto}`);
          prefixo = null;
        }
        const email =
          inicioEmail === -1
            ? null
            : itens.slice(inicioEmail).map((i) => i.texto).join("");
        if (!periodo) {
          problemas.push(`pág ${p}: registro antes da 1ª seção de período: ${textoLinha}`);
          continue;
        }
        if (email && !RE_EMAIL.test(email)) {
          problemas.push(`pág ${p}: e-mail inválido: ${textoLinha}`);
          continue;
        }
        alunos.push({
          matricula: mDados[1],
          nome: partesNome.join(" "),
          email,
          periodoIngresso: periodo,
        });
        ultimaDados = { y, indice: alunos.length - 1 };
        continue;
      }

      // Linha só-de-nome (nome longo quebrado): sufixo se estiver colada à
      // última linha de dados; senão, prefixo da próxima.
      if (!textoLinha.includes("@")) {
        if (ultimaDados && ultimaDados.y - y < MESMO_REGISTRO) {
          alunos[ultimaDados.indice].nome += ` ${textoLinha}`;
        } else if (!prefixo) {
          prefixo = { texto: textoLinha, y };
        } else {
          problemas.push(`pág ${p}: linha não reconhecida: ${textoLinha}`);
        }
        continue;
      }

      problemas.push(`pág ${p}: linha não reconhecida: ${textoLinha}`);
    }

    // Registros não atravessam páginas (tabela com bordas fecha cada linha).
    if (prefixo) {
      problemas.push(`pág ${p}: linha órfã no fim da página: ${prefixo.texto}`);
      prefixo = null;
    }
    ultimaDados = null;
  }
  await doc.cleanup();

  const vistas = new Set<string>();
  for (const a of alunos) {
    // O SIGAA exporta os nomes em CAIXA ALTA; normaliza só depois de o nome
    // estar inteiro (prefixos/sufixos de linhas quebradas já foram anexados).
    a.nome = formatarNomeProprio(a.nome);
    if (vistas.has(a.matricula)) problemas.push(`matrícula duplicada: ${a.matricula}`);
    vistas.add(a.matricula);
  }
  if (alunos.length === 0) problemas.push("nenhum aluno encontrado no PDF");
  if (totalDeclarado === null) {
    problemas.push("total declarado ('N discente(s) encontrado(s)') ausente no rodapé");
  } else if (totalDeclarado !== alunos.length) {
    problemas.push(
      `total declarado no relatório (${totalDeclarado}) difere do extraído (${alunos.length})`,
    );
  }

  if (problemas.length > 0) {
    throw new Error(
      `PDF não corresponde ao relatório esperado (${problemas.length} problema(s)): ` +
        problemas.slice(0, 5).join("; "),
    );
  }
  return alunos;
}
