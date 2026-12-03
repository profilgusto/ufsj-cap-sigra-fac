import Link from "next/link";
import { BotaoGithub } from "@/components/botao-github";
import {
  getUsuarioSessao,
  podeUsarFerramentas,
  podeVerAlunos,
  temPapel,
  type UsuarioSessao,
} from "@/lib/auth";

const LINK =
  "underline-offset-2 hover:text-ink hover:underline focus-visible:underline";

type Item = { href: string; rotulo: string };

/**
 * Rodapé da área logada (`/inicio`), no mesmo padrão visual do `Rodape` do
 * portal público, porém com atalhos internos do FAC. Os atalhos respeitam o
 * papel do usuário (mesmas regras do cartão de funcionalidades e do menu).
 */
export function RodapeFac({ usuario }: { usuario: UsuarioSessao }) {
  const ferramentas = podeUsarFerramentas(usuario);
  const admin = temPapel(usuario.papel, "admin");
  const sigra = temPapel(usuario.papel, "sigra");

  const curriculo: Item[] = [
    { href: "/disciplinas", rotulo: "Disciplinas" },
    { href: "/disciplinas?visao=mapa", rotulo: "Mapa curricular" },
    {
      href: "/disciplinas?visao=equivalencias",
      rotulo: "Equivalências entre PPCs",
    },
    { href: "/professores", rotulo: "Professores" },
  ];
  const semestre: Item[] = [
    { href: "/ofertas", rotulo: "Ofertas do Semestre" },
    ...(ferramentas
      ? [{ href: "/planos-ensino", rotulo: "Planos de Ensino" }]
      : usuario.papel === "colegiado"
        ? [
            {
              href: "/revisar-planos-ensino",
              rotulo: "Analisar Planos de Ensino",
            },
          ]
        : []),
  ];
  const discentes: Item[] = [
    ...(podeVerAlunos(usuario)
      ? [{ href: "/alunos", rotulo: "Alunos" }]
      : []),
    ...(ferramentas
      ? [{ href: "/inscricoes-periodicas", rotulo: "Inscrição Periódica" }]
      : []),
  ];
  const administracao: Item[] = [
    ...(admin
      ? [
          { href: "/atividade", rotulo: "Log de Atividades" },
          { href: "/usuarios-fac", rotulo: "Usuários do FAC" },
        ]
      : []),
    ...(sigra ? [{ href: "/graduacao", rotulo: "Gerenciar graduação" }] : []),
  ];

  const colunas: { id: string; titulo: string; itens: Item[] }[] = [
    { id: "curriculo", titulo: "Currículo", itens: curriculo },
    { id: "semestre", titulo: "Semestre letivo", itens: semestre },
    { id: "discentes", titulo: "Discentes", itens: discentes },
    { id: "administracao", titulo: "Administração", itens: administracao },
  ].filter((c) => c.itens.length > 0);

  return (
    <footer className="mt-12 border-t border-ufsj-gray/20 bg-[color-mix(in_srgb,var(--color-surface)_94%,black)] text-ink/70">
      <div className="mx-auto grid max-w-6xl gap-6 px-6 py-5 text-xs sm:grid-cols-2 lg:grid-cols-5">
        <section aria-labelledby="rodape-fac-id" className="space-y-1">
          <h2 id="rodape-fac-id" className="font-semibold text-ink/90">
            FAC
          </h2>
          <p>Ferramentas de Apoio à Coordenação</p>
          <p>UFSJ · Campus Alto Paraopeba · CAP</p>
          <p>
            <Link href="/inicio" className={LINK}>
              Início →
            </Link>
          </p>
          <p>
            <Link href="/" className={LINK}>
              Página pública →
            </Link>
          </p>
        </section>

        {colunas.map((c) => (
          <nav
            key={c.id}
            aria-labelledby={`rodape-fac-${c.id}`}
            className="space-y-1"
          >
            <h2 id={`rodape-fac-${c.id}`} className="font-semibold text-ink/90">
              {c.titulo}
            </h2>
            <ul className="space-y-1">
              {c.itens.map((i) => (
                <li key={i.href}>
                  <Link href={i.href} className={LINK}>
                    {i.rotulo}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      <div className="border-t border-ufsj-gray/20">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-2">
          <p className="text-[11px] text-ink/60">
            © {new Date().getFullYear()} UFSJ — Universidade Federal de São João
            del-Rei · Campus Alto Paraopeba. Área de trabalho das coordenações.
          </p>
          <div className="flex items-center gap-2 text-[11px] text-ink/60">
            <span>Colabore com o FAC:</span>
            <BotaoGithub />
          </div>
        </div>
      </div>
    </footer>
  );
}

/** Rodapé da área logada para páginas que ainda não carregaram a sessão. */
export async function RodapeFacSessao() {
  const usuario = await getUsuarioSessao();
  return usuario ? <RodapeFac usuario={usuario} /> : null;
}
