/**
 * Aplica no banco as correções de extração dos PPCs (auditoria dos PDFs em
 * web/public/ppcs-cursos-cap/ contra o que estava gravado). Idempotente.
 *
 * Ops: definir | substituir_texto | remover (disciplina sem ofertas).
 * Fonte: data/correcoes-ppc/*.json — arrays de operações:
 *   { curso, ano, disciplina, op: "definir"|"substituir_texto", campo,
 *     valor | de+para, motivo }
 * (formato descrito em data/correcoes-ppc/LEIAME.md).
 *
 * Uso (na raiz de web/, com o Postgres no ar):
 *   node scripts/corrigir-extracoes-ppc.ts --dry   # só relata
 *   node scripts/corrigir-extracoes-ppc.ts         # grava (numa transação)
 *
 * - Falha (e não grava nada) se uma disciplina não existir ou um "de" não for
 *   achado e o "para" também não estiver lá (isto é, não foi aplicada antes).
 * - Não mexe em `revisado`.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { and, eq } from "drizzle-orm";
import postgres from "postgres";
import { curso, ppc, disciplina } from "../src/db/schema.ts";

type Seg = { texto: string; bold?: boolean; italic?: boolean };
type Ref = { ordem: number; segmentos: Seg[] };

type Op = {
  curso: string;
  ano: number;
  disciplina: string;
  op: "definir" | "substituir_texto" | "remover";
  campo: string;
  valor?: unknown;
  de?: string;
  para?: string;
  motivo?: string;
};

const CAMPOS: Record<string, keyof typeof disciplina.$inferInsert> = {
  componente_curricular: "componenteCurricular",
  periodo: "periodo",
  natureza: "natureza",
  unidade_academica: "unidadeAcademica",
  codigo_sigaa: "codigoSigaa",
  ch_total: "chTotal",
  ch_teorica: "chTeorica",
  ch_pratica: "chPratica",
  pre_requisito: "preRequisito",
  correquisito: "correquisito",
  ementa: "ementa",
  objetivos: "objetivos",
  bibliografia_basica: "bibliografiaBasica",
  bibliografia_complementar: "bibliografiaComplementar",
  pagina_ppc: "paginaPpc",
};
const BIBLIO = new Set(["bibliografia_basica", "bibliografia_complementar"]);
const NUMERICOS = new Set(["ch_total", "ch_teorica", "ch_pratica", "pagina_ppc"]);

const dry = process.argv.includes("--dry");
const dir = resolve(import.meta.dirname, "../../data/correcoes-ppc");
const arquivos = readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
const ops: (Op & { arquivo: string })[] = arquivos.flatMap((f) =>
  (JSON.parse(readFileSync(join(dir, f), "utf8")) as Op[]).map((o) => ({
    ...o,
    arquivo: f,
  })),
);

const norm = (s: string) => s.replace(/\s+/g, " ").trim();
const textoRef = (r: Ref) => r.segmentos.map((s) => s.texto).join("");

/** Troca `de` por `para` dentro de uma referência, preservando a formatação. */
function substituirEmRef(r: Ref, de: string, para: string): Ref {
  const total = textoRef(r);
  if (!total.includes(de)) return r;
  const unico = r.segmentos.find((s) => s.texto.includes(de));
  if (unico) {
    return {
      ...r,
      segmentos: r.segmentos.map((s) =>
        s === unico ? { ...s, texto: s.texto.replace(de, para) } : s,
      ),
    };
  }
  // "de" atravessa segmentos: achata a referência em texto simples.
  return { ...r, segmentos: [{ texto: total.replace(de, para) }] };
}

function novasReferencias(atuais: Ref[], textos: string[]): Ref[] {
  const porTexto = new Map(atuais.map((r) => [norm(textoRef(r)), r]));
  return textos.map((t, i) => {
    const existente = porTexto.get(norm(t));
    return existente
      ? { ...existente, ordem: i + 1 }
      : { ordem: i + 1, segmentos: [{ texto: norm(t) }] };
  });
}

// Renomeações: operações posteriores podem citar o nome antigo ou o novo.
const renomeadas = new Map<string, string>(); // "curso|ano|antigo" -> novo
for (const o of ops) {
  if (o.campo !== "componente_curricular") continue;
  const novo =
    o.op === "definir" ? String(o.valor) : o.disciplina.replace(o.de ?? "", o.para ?? "");
  if (novo !== o.disciplina) renomeadas.set(`${o.curso}|${o.ano}|${o.disciplina}`, novo);
}

const client = postgres(
  process.env.DATABASE_URL ?? "postgres://planos:planos@localhost:5432/planos",
);
const db = drizzle(client);

let aplicadas = 0;
let jaFeitas = 0;
const erros: string[] = [];

class Desfazer extends Error {}
let falhou: string | null = null;

try {
await db.transaction(async (tx) => {
  for (const o of ops) {
    const rotulo = `${o.arquivo}: ${o.curso} ${o.ano} / ${o.disciplina} / ${o.campo}`;
    const chave = CAMPOS[o.campo];
    if (!chave) {
      erros.push(`${rotulo}: campo desconhecido`);
      continue;
    }
    const nomeAtual = (nome: string) =>
      renomeadas.get(`${o.curso}|${o.ano}|${nome}`) ?? nome;
    let [row] = await tx
      .select({ d: disciplina })
      .from(disciplina)
      .innerJoin(ppc, eq(ppc.id, disciplina.ppcId))
      .innerJoin(curso, eq(curso.id, ppc.cursoId))
      .where(
        and(
          eq(curso.sigla, o.curso),
          eq(ppc.ano, o.ano),
          eq(disciplina.componenteCurricular, o.disciplina),
        ),
      );
    if (!row && nomeAtual(o.disciplina) !== o.disciplina) {
      [row] = await tx
        .select({ d: disciplina })
        .from(disciplina)
        .innerJoin(ppc, eq(ppc.id, disciplina.ppcId))
        .innerJoin(curso, eq(curso.id, ppc.cursoId))
        .where(
          and(
            eq(curso.sigla, o.curso),
            eq(ppc.ano, o.ano),
            eq(disciplina.componenteCurricular, nomeAtual(o.disciplina)),
          ),
        );
    }
    if (!row && o.op === "remover") {
      jaFeitas++;
      continue;
    }
    if (!row) {
      // renomeação já aplicada? (campo componente_curricular)
      if (o.campo === "componente_curricular" && o.op === "definir") {
        const [feito] = await tx
          .select({ id: disciplina.id })
          .from(disciplina)
          .innerJoin(ppc, eq(ppc.id, disciplina.ppcId))
          .innerJoin(curso, eq(curso.id, ppc.cursoId))
          .where(
            and(
              eq(curso.sigla, o.curso),
              eq(ppc.ano, o.ano),
              eq(disciplina.componenteCurricular, String(o.valor)),
            ),
          );
        if (feito) {
          jaFeitas++;
          continue;
        }
      }
      erros.push(`${rotulo}: disciplina não encontrada`);
      continue;
    }
    if (o.op === "remover") {
      // falha (FK) se houver oferta/plano ligados; equivalências saem em cascata
      aplicadas++;
      if (dry) console.log(`  ~ ${rotulo} (remover)`);
      else await tx.delete(disciplina).where(eq(disciplina.id, row.d.id));
      continue;
    }
    const atual = row.d[chave as keyof typeof row.d] as unknown;
    let novo: unknown;

    if (o.op === "definir") {
      if (BIBLIO.has(o.campo)) {
        if (!Array.isArray(o.valor)) {
          erros.push(`${rotulo}: valor de bibliografia deve ser array de strings`);
          continue;
        }
        novo = novasReferencias(atual as Ref[], o.valor as string[]);
      } else if (NUMERICOS.has(o.campo)) {
        novo = o.valor === null ? null : Number(o.valor);
      } else {
        novo = o.valor;
      }
    } else {
      if (o.de === undefined || o.para === undefined) {
        erros.push(`${rotulo}: substituir_texto exige de/para`);
        continue;
      }
      if (BIBLIO.has(o.campo)) {
        const refs = atual as Ref[];
        // "para" pode conter "de" (ex.: "v." -> "v. 2."): então já aplicada = "para" presente
        const aplicada = refs.some((r) => textoRef(r).includes(o.para!));
        const tem = !(o.para.includes(o.de) && aplicada) &&
          refs.some((r) => textoRef(r).includes(o.de!));
        if (!tem) {
          if (aplicada) {
            jaFeitas++;
            continue;
          }
          erros.push(`${rotulo}: trecho "${o.de.slice(0, 50)}" não encontrado`);
          continue;
        }
        novo = refs.map((r) => substituirEmRef(r, o.de!, o.para!));
      } else {
        const s = String(atual ?? "");
        const aplicada = s.includes(o.para);
        if (!s.includes(o.de) || (o.para.includes(o.de) && aplicada)) {
          if (aplicada) {
            jaFeitas++;
            continue;
          }
          erros.push(`${rotulo}: trecho "${o.de.slice(0, 50)}" não encontrado`);
          continue;
        }
        novo = s.replace(o.de, o.para);
      }
    }

    if (JSON.stringify(novo) === JSON.stringify(atual)) {
      jaFeitas++;
      continue;
    }
    aplicadas++;
    if (dry) console.log(`  ~ ${rotulo}`);
    else {
      // Optativa não tem período: ao marcar a natureza como Optativa, o período vira "-".
      const extra = chave === "natureza" && novo === "Optativa" ? { periodo: "-" } : {};
      await tx.update(disciplina).set({ [chave]: novo, ...extra }).where(eq(disciplina.id, row.d.id));
    }
  }
  if (erros.length > 0) {
    // desfaz tudo: relata e aborta a transação
    falhou = "ERROS:\n" + erros.map((e) => " - " + e).join("\n");
    throw new Desfazer();
  }
  if (dry) throw new Desfazer(); // simulação: desfaz tudo
});
} catch (e) {
  if (!(e instanceof Desfazer)) throw e;
}
await client.end();
if (falhou) {
  console.error(falhou);
  process.exit(1);
}
console.log(
  `Correções${dry ? " (simulação)" : ""}: ${aplicadas} ${dry ? "a aplicar" : "aplicadas"}, ${jaFeitas} já estavam feitas.`,
);
