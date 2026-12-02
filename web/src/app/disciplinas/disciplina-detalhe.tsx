import Link from "next/link";
import { Bibliografia } from "@/components/bibliografia";
import type { ReferenciaBibliografica } from "@/db/schema";
import { trechosRequisito, type Candidata } from "./requisitos";

/**
 * Dados completos de uma disciplina para o corpo de detalhes — o mesmo bloco
 * de campos + ementa/objetivos/bibliografia exibido tanto na página dedicada
 * (`/disciplinas/[id]`) quanto no modal sobreposto aberto a partir da caixa de
 * informações rápidas (ver `DisciplinaDetalheModal`).
 */
export type DisciplinaDetalheDados = {
  id: string;
  componenteCurricular: string;
  curriculo: string;
  periodo: string;
  natureza: string;
  unidadeAcademica: string;
  grau: string;
  codigoSigaa: string | null;
  chTeorica: number | null;
  chPratica: number | null;
  chTotal: number;
  preRequisito: string;
  correquisito: string;
  ementa: string;
  objetivos: string;
  bibliografiaBasica: ReferenciaBibliografica[];
  bibliografiaComplementar: ReferenciaBibliografica[];
  /** Demais disciplinas do mesmo PPC, para linkar os nomes citados nos requisitos. */
  candidatas: Candidata[];
  /** Equivalentes no outro currículo do curso. */
  equivalentes: { id: string; nome: string }[];
};

/**
 * Um nome de disciplina reconhecido nos requisitos: navega para a página no
 * modo padrão (`voltarHref`) ou troca a disciplina no lugar quando o corpo está
 * dentro do modal sobreposto (`onNavegar`).
 */
function LinkDisciplina({
  id,
  voltarHref,
  onNavegar,
  className = "text-accent hover:underline",
  children,
}: {
  id: string;
  voltarHref?: string;
  onNavegar?: (id: string) => void;
  className?: string;
  children: React.ReactNode;
}) {
  if (onNavegar) {
    return (
      <button
        type="button"
        onClick={() => onNavegar(id)}
        className={`text-left ${className}`}
      >
        {children}
      </button>
    );
  }
  const query = voltarHref ? `?voltar=${encodeURIComponent(voltarHref)}` : "";
  return (
    <Link href={`/disciplinas/${id}${query}`} className={className}>
      {children}
    </Link>
  );
}

/**
 * Cartão de um parâmetro da disciplina, no mesmo estilo dos cards da tela de
 * edição do plano de ensino (borda suave + fundo levemente destacado).
 */
function Cartao({
  rotulo,
  children,
}: {
  rotulo: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-ufsj-gray/20 bg-ufsj-gray/5 px-3 py-2">
      <dt className="text-xs font-medium uppercase tracking-wide text-ufsj-gray">
        {rotulo}
      </dt>
      <dd className="mt-0.5">{children}</dd>
    </div>
  );
}

function CampoRequisito({
  rotulo,
  valor,
  candidatas,
  voltarHref,
  onNavegar,
}: {
  rotulo: string;
  valor: string;
  candidatas: Candidata[];
  voltarHref?: string;
  onNavegar?: (id: string) => void;
}) {
  const trechos = trechosRequisito(valor, candidatas);
  return (
    <Cartao rotulo={rotulo}>
      {trechos.map((t, i) =>
        t.id ? (
          <LinkDisciplina
            key={i}
            id={t.id}
            voltarHref={voltarHref}
            onNavegar={onNavegar}
          >
            {t.texto}
          </LinkDisciplina>
        ) : (
          <span key={i}>{t.texto}</span>
        ),
      )}
    </Cartao>
  );
}

function CampoEquivalencia({
  equivalentes,
  voltarHref,
  onNavegar,
}: {
  equivalentes: { id: string; nome: string }[];
  voltarHref?: string;
  onNavegar?: (id: string) => void;
}) {
  return (
    <Cartao rotulo="Equivalência">
      {equivalentes.map((e, i) => (
        <span key={e.id}>
          {i > 0 && ", "}
          <LinkDisciplina id={e.id} voltarHref={voltarHref} onNavegar={onNavegar}>
            {e.nome}
          </LinkDisciplina>
        </span>
      ))}
    </Cartao>
  );
}

function Campo({
  rotulo,
  valor,
}: {
  rotulo: string;
  valor: string | number | null;
}) {
  return <Cartao rotulo={rotulo}>{valor ?? "—"}</Cartao>;
}

function Secao({
  titulo,
  children,
}: {
  titulo: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h2 className="mb-2 border-b border-ufsj-gray/30 pb-1 font-bold uppercase">
        {titulo}
      </h2>
      <div className="text-justify leading-relaxed">{children}</div>
    </section>
  );
}

/**
 * Corpo dos detalhes de uma disciplina (campos fixos + ementa/objetivos/
 * bibliografia). Sem `onNavegar`, os requisitos e equivalentes viram links de
 * página (usa `voltarHref` para o retorno). Com `onNavegar`, viram botões que
 * trocam a disciplina no lugar — usado no modal sobreposto.
 */
export function DisciplinaDetalhe({
  dados: d,
  voltarHref,
  onNavegar,
}: {
  dados: DisciplinaDetalheDados;
  voltarHref?: string;
  onNavegar?: (id: string) => void;
}) {
  return (
    <div className="space-y-8">
      <Secao titulo="Informações Gerais">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Campo rotulo="Currículo" valor={d.curriculo} />
        <Campo
          rotulo="Período"
          valor={/^\d/.test(d.periodo) ? `${d.periodo} período` : "Optativa"}
        />
        <Campo rotulo="Tipo" valor={d.natureza} />
        <Campo rotulo="Unidade Acadêmica" valor={d.unidadeAcademica} />
        <Campo rotulo="Grau" valor={d.grau} />
        <Campo rotulo="Código SIGAA" valor={d.codigoSigaa} />
        <Campo rotulo="CH Teórica" valor={d.chTeorica} />
        <Campo rotulo="CH Prática" valor={d.chPratica} />
        <Campo rotulo="CH Total" valor={d.chTotal} />
        <CampoRequisito
          rotulo="Pré-requisito"
          valor={d.preRequisito}
          candidatas={d.candidatas}
          voltarHref={voltarHref}
          onNavegar={onNavegar}
        />
        <CampoRequisito
          rotulo="Correquisito"
          valor={d.correquisito}
          candidatas={d.candidatas}
          voltarHref={voltarHref}
          onNavegar={onNavegar}
        />
        {d.equivalentes.length > 0 && (
          <CampoEquivalencia
            equivalentes={d.equivalentes}
            voltarHref={voltarHref}
            onNavegar={onNavegar}
          />
        )}
      </dl>
      </Secao>

      <Secao titulo="Ementa">
        <p>{d.ementa}</p>
      </Secao>

      <Secao titulo="Objetivos">
        <p>{d.objetivos}</p>
      </Secao>

      <Secao titulo="Bibliografia Básica">
        <Bibliografia refs={d.bibliografiaBasica} />
      </Secao>

      <Secao titulo="Bibliografia Complementar">
        <Bibliografia refs={d.bibliografiaComplementar} />
      </Secao>
    </div>
  );
}
