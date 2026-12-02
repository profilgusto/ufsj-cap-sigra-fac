import Link from "next/link";
import { RodapeFac } from "@/components/rodape-fac";
import { Topbar } from "@/components/topbar";
import {
  getUsuarioSessao,
  podeUsarFerramentas,
  podeVerAlunos,
} from "@/lib/auth";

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

export default async function InicioPage() {
  const usuario = await getUsuarioSessao();
  // O colegiado só enxerga os cards de "Dados" (em leitura); as ferramentas
  // são de coordenação, SIGRA e admin.
  const verAlunos = usuario !== null && podeVerAlunos(usuario);
  const secoes = [
    {
      titulo: "Dados",
      cards: dadosDoSistema.filter((c) => c.href !== "/alunos" || verAlunos),
    },
    {
      titulo: "Ferramentas",
      cards: usuario !== null && podeUsarFerramentas(usuario) ? ferramentas : [],
    },
  ];
  const secoesVisiveis = secoes.filter((s) => s.cards.length > 0);

  return (
    <>
      <main className="flex-1">
        <Topbar
          titulo="FAC"
          subtitulo={
            <h2 className="font-normal">Ferramentas de Apoio à Coordenação</h2>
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
                    className="group rounded-lg border border-ufsj-gray/30 bg-card p-5 shadow-sm transition hover:border-ufsj-red hover:shadow"
                  >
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
