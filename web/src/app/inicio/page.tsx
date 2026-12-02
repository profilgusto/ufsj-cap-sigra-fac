import Link from "next/link";
import { RodapeFac } from "@/components/rodape-fac";
import { Topbar } from "@/components/topbar";
import { getUsuarioSessao, podeVerDadosSensiveis } from "@/lib/auth";

const funcionalidades = [
  {
    href: "/disciplinas",
    titulo: "Disciplinas",
    descricao: "Catálogo das disciplinas por PPC, ementas e bibliografias",
    sensivel: false,
  },
  {
    href: "/professores",
    titulo: "Professores",
    descricao: "Cadastro dos docentes e seus departamentos",
    sensivel: false,
  },
  {
    href: "/alunos",
    titulo: "Alunos",
    descricao: "Discentes com vínculo ativo: nome, matrícula e e-mail",
    sensivel: true,
  },
  {
    href: "/ofertas",
    titulo: "Ofertas do Semestre",
    descricao:
      "Atribuição de disciplinas do PPC a professores no semestre ativo",
    sensivel: false,
  },
  {
    href: "/planos-ensino",
    titulo: "Planos de Ensino",
    descricao:
      "Acompanhamento dos planos: envio de links, preenchimento e geração dos PDFs",
    sensivel: false,
  },
  {
    href: "/inscricoes-periodicas",
    titulo: "Inscrição Periódica",
    descricao:
      "Casos omissos da inscrição periódica: recebimento, análise e parecer",
    sensivel: true,
  },
];

export default async function InicioPage() {
  const usuario = await getUsuarioSessao();
  // Dados sensíveis de discentes (alunos, inscrições) somem para "visualização".
  const verSensiveis = usuario !== null && podeVerDadosSensiveis(usuario);
  const cards = funcionalidades.filter((f) => !f.sensivel || verSensiveis);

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
          <nav className="grid gap-4 sm:grid-cols-2">
            {cards.map(({ href, titulo, descricao }) => (
              <Link
                key={href}
                href={href}
                className="group rounded-lg border border-ufsj-gray/30 bg-card p-5 shadow-sm transition hover:border-ufsj-red hover:shadow"
              >
                <h2 className="font-semibold text-accent group-hover:underline">
                  {titulo} →
                </h2>
                <p className="mt-1 text-sm text-ufsj-gray">{descricao}</p>
              </Link>
            ))}
          </nav>
        </section>
      </main>
      {usuario && <RodapeFac usuario={usuario} />}
    </>
  );
}
