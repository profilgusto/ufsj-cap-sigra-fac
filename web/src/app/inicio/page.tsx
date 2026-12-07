import Link from "next/link";
import { RodapeFac } from "@/components/rodape-fac";
import { Topbar } from "@/components/topbar";
import {
  getUsuarioSessao,
  podeUsarFerramentas,
  podeVerAlunos,
} from "@/lib/auth";
import {
  contarPlanosParaRevisar,
  podeVerNotificacaoRevisao,
} from "@/lib/revisao-planos";


export const metadata = { title: "Início" };

const dadosDoSistema = [
  {
    href: "/disciplinas",
    titulo: "Disciplinas",
    descricao: "Catálogo das disciplinas por PPC, ementas e bibliografias",
  },
  {
    href: "/professores",
    titulo: "Professores",
    descricao: "Cadastro dos docentes e seus departamentos",
  },
  {
    href: "/alunos",
    titulo: "Alunos",
    descricao: "Discentes com vínculo ativo: nome, matrícula e e-mail",
  },
  {
    href: "/ofertas",
    titulo: "Ofertas do Semestre",
    descricao:
      "Atribuição de disciplinas do PPC a professores em cada semestre",
  },
  {
    href: "/calendario-academico",
    titulo: "Calendário Acadêmico",
    descricao: "Datas do calendário acadêmico da graduação da UFSJ (2026 e 2027)",
  },
];

const ferramentas = [
  {
    href: "/planos-ensino",
    titulo: "Planos de Ensino",
    descricao:
      "Acompanhamento dos planos: envio de links, preenchimento e geração dos PDFs",
  },
  {
    href: "/inscricoes-periodicas",
    titulo: "Inscrição Periódica",
    descricao:
      "Casos omissos da inscrição periódica: recebimento, análise e parecer",
  },
];

/** Única ferramenta do colegiado: analisar os planos de ensino do próprio curso. */
const ferramentasColegiado = [
  {
    href: "/revisar-planos-ensino",
    titulo: "Analisar Planos de Ensino",
    descricao:
      "Planos de ensino do curso à espera de análise: devolver ao docente ou marcar como válido",
  },
];

export const dynamic = "force-dynamic";

export default async function InicioPage() {
  const usuario = await getUsuarioSessao();
  const revisao =
    usuario !== null
      ? await contarPlanosParaRevisar(usuario)
      : { atribuidos: 0, total: 0, href: "/revisar-planos-ensino" };
  const cardAnalise = {
    ...ferramentasColegiado[0],
    href: revisao.href,
  };
  const temRevisao = revisao.total > 0;
  const cardsBase =
    usuario === null
      ? []
      : podeUsarFerramentas(usuario)
        ? ferramentas
        : usuario.papel === "colegiado"
          ? [cardAnalise]
          : [];
  // Admin e coordenação só veem a análise quando há planos à espera dela
  // (o colegiado a vê sempre).
  const cardsFerramentas =
    usuario !== null &&
    podeUsarFerramentas(usuario) &&
    podeVerNotificacaoRevisao(usuario) &&
    temRevisao
      ? [...cardsBase, cardAnalise]
      : cardsBase;
  // O colegiado enxerga os cards de "Dados" (em leitura) e, em "Ferramentas",
  // só a análise de planos; as demais ferramentas são de coordenação, SIGRA e
  // admin.
  const verAlunos = usuario !== null && podeVerAlunos(usuario);
  const secoes = [
    {
      titulo: "Dados",
      cards: dadosDoSistema.filter((c) => c.href !== "/alunos" || verAlunos),
    },
    {
      titulo: "Ferramentas",
      cards: cardsFerramentas,
    },
  ];
  const secoesVisiveis = secoes.filter((s) => s.cards.length > 0);

  return (
    <>
      <main className="flex-1">
        <Topbar
          titulo="FAC"
          subtitulo={
            <h2 className="font-normal max-sm:hidden">Ferramentas de Apoio à Coordenação</h2>
          }
        />

        <section className="mx-auto max-w-5xl px-6 py-10 space-y-8">
          {secoesVisiveis.map((secao) => (
            <div key={secao.titulo}>
              <h2 className="mb-3 border-b border-ufsj-gray/30 pb-1 font-bold">
                {secao.titulo}
              </h2>
              <nav className="grid gap-4 sm:grid-cols-2">
                {secao.cards.map(({ href, titulo, descricao }) => (
                  <Link
                    key={href}
                    href={href}
                    className="group relative rounded-lg border border-ufsj-gray/30 bg-card p-5 shadow-sm transition hover:border-ufsj-red hover:shadow"
                  >
                    {href === cardAnalise.href && temRevisao && (
                      <span
                        title={`${revisao.atribuidos} plano(s) atribuído(s) a você de ${revisao.total} à espera de revisão`}
                        aria-label={`${revisao.atribuidos} de ${revisao.total} planos à espera de revisão`}
                        className="absolute right-3 top-3 rounded-full bg-ufsj-red px-2 py-0.5 text-xs font-bold text-white shadow"
                      >
                        {revisao.atribuidos}/{revisao.total}
                      </span>
                    )}
                    <h3 className="font-semibold text-accent group-hover:underline">
                      {titulo} →
                    </h3>
                    <p className="mt-1 text-sm text-ufsj-gray">{descricao}</p>
                  </Link>
                ))}
              </nav>
            </div>
          ))}
        </section>
      </main>
      {usuario && <RodapeFac usuario={usuario} />}
    </>
  );
}
