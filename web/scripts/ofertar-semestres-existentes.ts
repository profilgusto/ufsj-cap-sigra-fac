/**
 * Migração de dados (rodar UMA vez no deploy que introduz "Alterar Oferta"):
 * dá aos semestres já cadastrados a oferta padrão, aplicando a mesma regra de
 * `ofertarObrigatorias` (src/lib/ppc-grade-db.ts) em ordem cronológica, por
 * curso:
 *   - obrigatórias do PPC que a grade "PPC por período" do semestre define;
 *   - optativas: herdam o status de ofertada do semestre anterior.
 * Antes disso "ofertada" era implícito (a grade toda aparecia em /ofertas); agora
 * é a existência da linha em `oferta`.
 *
 * Idempotente e só acrescenta: ofertas existentes (com professores, planos…)
 * não são tocadas. Uso (na raiz de web/, após as migrações):
 *   npm run ofertar:semestres-existentes           # grava
 *   npm run ofertar:semestres-existentes -- --dry  # só mostra o que faria
 *
 * A resolução da grade espelha `gradeEfetiva` (própria → herdada → legada); o
 * script não importa de "@/…" porque o node o roda sem o alias do Next.
 */
import { drizzle } from "drizzle-orm/postgres-js";
import { eq } from "drizzle-orm";
import postgres from "postgres";
import {
  curso,
  disciplina,
  oferta,
  ppc,
  semestre,
  semestrePpc,
} from "../src/db/schema.ts";
import { disciplinaNaGrade, gradeDaVigencia } from "../src/lib/ppc-grade.ts";

const seco = process.argv.includes("--dry");

const client = postgres(
  process.env.DATABASE_URL ?? "postgres://planos:planos@localhost:5432/planos",
);
const db = drizzle(client);

const cursos = await db.select().from(curso);
const todasOfertas = await db.select().from(oferta);
const ofertadasPorSemestre = new Map<string, Set<string>>();
for (const o of todasOfertas) {
  const set = ofertadasPorSemestre.get(o.semestreId) ?? new Set<string>();
  set.add(o.disciplinaId);
  ofertadasPorSemestre.set(o.semestreId, set);
}

let total = 0;
for (const c of cursos) {
  const ppcs = await db.select().from(ppc).where(eq(ppc.cursoId, c.id));
  const anoPorPpcId = new Map(ppcs.map((p) => [p.id, p.ano]));
  const legada = gradeDaVigencia(c.periodos ?? 10, ppcs);

  const discs = (
    await db
      .select({
        id: disciplina.id,
        periodo: disciplina.periodo,
        natureza: disciplina.natureza,
        ppcId: disciplina.ppcId,
      })
      .from(disciplina)
  ).filter((d) => anoPorPpcId.has(d.ppcId));
  const ehObrigatoria = (n: string) => /^obrigat/i.test(n);

  const semestres = (
    await db.select().from(semestre).where(eq(semestre.cursoId, c.id))
  ).sort((a, b) => a.ano - b.ano || a.numero - b.numero);
  const linhasGrade = await db.select().from(semestrePpc);
  const gradePorSemestre = new Map<string, Map<number, number | undefined>>();
  for (const l of linhasGrade) {
    const m = gradePorSemestre.get(l.semestreId) ?? new Map();
    m.set(l.periodo, anoPorPpcId.get(l.ppcId));
    gradePorSemestre.set(l.semestreId, m);
  }

  let anterior: (typeof semestres)[number] | undefined;
  let gradeVigente: Map<number, number | undefined> | undefined;
  for (const s of semestres) {
    // Grade do semestre: a própria; senão a do anterior mais recente que tenha.
    gradeVigente = gradePorSemestre.get(s.id) ?? gradeVigente;
    const anos = legada.map((l, i) => gradeVigente?.get(i + 1) ?? l);

    const ja = ofertadasPorSemestre.get(s.id) ?? new Set<string>();
    const alvo = new Set<string>();
    for (const d of discs) {
      if (ehObrigatoria(d.natureza)) {
        if (disciplinaNaGrade(d.periodo, anoPorPpcId.get(d.ppcId)!, anos))
          alvo.add(d.id);
      } else if (anterior && ofertadasPorSemestre.get(anterior.id)?.has(d.id)) {
        alvo.add(d.id);
      }
    }
    const novas = [...alvo].filter((id) => !ja.has(id));
    console.log(
      `${c.sigla} ${s.ano}/${s.numero}: ${ja.size} já ofertadas, +${novas.length}`,
    );
    if (novas.length > 0 && !seco) {
      await db
        .insert(oferta)
        .values(novas.map((disciplinaId) => ({ disciplinaId, semestreId: s.id })))
        .onConflictDoNothing();
    }
    for (const id of novas) ja.add(id);
    ofertadasPorSemestre.set(s.id, ja);
    total += novas.length;
    anterior = s;
  }
}

console.log(`${seco ? "(simulação) " : ""}${total} oferta(s) a criar/criadas.`);
await client.end();
