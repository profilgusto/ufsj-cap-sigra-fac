import type { InferSelectModel } from "drizzle-orm";
import type { disciplina } from "@/db/schema";
import type { DisciplinaDefaults } from "@/app/disciplinas/nova/disciplina-form";

type DisciplinaRow = InferSelectModel<typeof disciplina>;

/**
 * Reconstrói a lista de disciplinas a partir do texto salvo (junção com " e ").
 * Não dá para dividir por " e " ingenuamente: nomes de disciplina contêm " e "
 * (ex.: "Programação Orientada a Objetos e Controle de Sistemas Dinâmicos").
 * Acumulamos de forma gulosa até bater com um nome conhecido; sobras (nomes que
 * não estão mais no catálogo) viram um chip próprio.
 */
export function parseRequisitos(valor: string, nomes: string[]): string[] {
  if (!valor || valor === "não há") return [];
  if (nomes.includes(valor)) return [valor];

  const conhecidos = new Set(nomes);
  const partes = valor.split(" e ");
  const resultado: string[] = [];
  let buffer = "";
  for (const parte of partes) {
    buffer = buffer ? `${buffer} e ${parte}` : parte;
    if (conhecidos.has(buffer)) {
      resultado.push(buffer);
      buffer = "";
    }
  }
  if (buffer) resultado.push(buffer);
  return resultado;
}

/** Converte uma linha do banco nos valores iniciais do formulário de edição. */
export function montarDefaults(
  d: DisciplinaRow,
  disciplinasNomes: string[],
  equivalentes: string[] = [],
): DisciplinaDefaults {
  return {
    ppcId: d.ppcId,
    componenteCurricular: d.componenteCurricular,
    natureza: d.natureza,
    periodo: d.periodo,
    unidadeAcademica: d.unidadeAcademica ? [d.unidadeAcademica] : [],
    grau: d.grau,
    turno: d.turno ?? "",
    codigoSigaa: d.codigoSigaa ?? "",
    chTeorica: d.chTeorica != null ? String(d.chTeorica) : "",
    chPratica: d.chPratica != null ? String(d.chPratica) : "",
    preRequisito: parseRequisitos(d.preRequisito, disciplinasNomes),
    correquisito: parseRequisitos(d.correquisito, disciplinasNomes),
    equivalentes,
    ementa: d.ementa,
    objetivos: d.objetivos,
    bibliografiaBasica: d.bibliografiaBasica,
    bibliografiaComplementar: d.bibliografiaComplementar,
  };
}
