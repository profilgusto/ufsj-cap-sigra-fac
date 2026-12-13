import { z } from "zod";

/**
 * Schema Zod do arquivo `data/ppc-*.json` — fonte de verdade dos campos
 * fixos extraídos dos PPCs (doc de arquitetura §5).
 */

export const segmentoTextoSchema = z.object({
  texto: z.string().min(1),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
});

export const referenciaSchema = z.object({
  ordem: z.number().int().positive(),
  segmentos: z.array(segmentoTextoSchema).min(1),
});

export const disciplinaJsonSchema = z.object({
  componente_curricular: z.string().min(1),
  periodo: z.string().min(1), // "1º", ...; optativas: "-"
  curriculo: z.string().min(1), // "2010" | "2023"
  unidade_academica: z.string().min(1),
  grau: z.string().min(1),
  natureza: z.enum(["Obrigatória", "Optativa"]),
  turno: z.string().nullable(),
  codigo_sigaa: z.string().nullable(),
  ch_total: z.number().int().nonnegative(),
  // null quando o PPC não discrimina teórica/prática (ex.: trabalho de
  // contextualização, cuja carga é só "total").
  ch_teorica: z.number().int().nonnegative().nullable(),
  ch_pratica: z.number().int().nonnegative().nullable(),
  pre_requisito: z.string().min(1),
  // pode ser vazio: algumas fichas do PPC deixam o campo em branco
  correquisito: z.string(),
  ementa: z.string().min(1),
  // pode ser vazio: Controle Adaptativo (PPC 2010) tem o quadro de objetivos em branco
  objetivos: z.string(),
  bibliografia_basica: z.array(referenciaSchema).min(1),
  bibliografia_complementar: z.array(referenciaSchema).min(1),
  /** Página do arquivo PDF do PPC onde está a ementa (1-indexada). */
  pagina_ppc: z.number().int().positive().nullable().default(null),
});

export const ppcJsonSchema = z.object({
  ppc: z.object({
    // cada curso tem seus próprios anos de PPC (ex.: Civil 2018/2023, Química 2017)
    ano: z.number().int().min(2000).max(2100),
    rotulo: z.string().min(1),
  }),
  disciplinas: z.array(disciplinaJsonSchema).min(1),
});

export type PpcJson = z.infer<typeof ppcJsonSchema>;
export type DisciplinaJson = z.infer<typeof disciplinaJsonSchema>;
