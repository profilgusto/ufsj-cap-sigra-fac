import Link from "next/link";
import { BotaoGithub } from "@/components/botao-github";

const LINK =
  "underline-offset-2 hover:text-ink hover:underline focus-visible:underline max-sm:inline-block max-sm:py-1";

/** Páginas dos cursos de graduação do CAP, em ordem alfabética pelo nome. */
const CURSOS = [
  { nome: "Eng. Civil", href: "https://ufsj.edu.br/ccivi/" },
  { nome: "Eng. da Computação e IA", href: "https://cecia.ufsj.edu.br/" },
  { nome: "Eng. Mecatrônica", href: "https://www.ufsj.edu.br/cemec/" },
  { nome: "Eng. Química", href: "https://ufsj.edu.br/cquim/" },
  { nome: "Eng. de Telecomunicações", href: "https://ufsj.edu.br/ctele/" },
] as const;

/**
 * Rodapé institucional do portal público, no padrão dos sites universitários:
 * identificação da instituição, endereço/localização, links úteis e linha de
 * direitos. Discreto: fundo um pouco mais escuro que o da página, texto atenuado.
 */
export function Rodape() {
  return (
    <footer className="mt-12 max-sm:mt-6 border-t border-ufsj-gray/20 bg-[color-mix(in_srgb,var(--color-surface)_94%,black)] text-ink/70">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-x-4 gap-y-3 px-4 py-3 text-xs sm:grid-cols-2 sm:gap-6 sm:px-6 sm:py-5 lg:grid-cols-4">
        <section aria-labelledby="rodape-instituicao" className="col-span-2 space-y-0.5 sm:col-span-1 sm:space-y-1">
          <h2 id="rodape-instituicao" className="font-semibold text-ink/90">
            Universidade Federal de São João del-Rei
          </h2>
          <p >Campus Alto Paraopeba · CAP</p>
          <p >
            FAC — Ferramentas de Apoio à Coordenação dos cursos de graduação
          </p>
        </section>

        <section aria-labelledby="rodape-endereco" className="col-span-2 space-y-0.5 sm:col-span-1 sm:space-y-1">
          <h2 id="rodape-endereco" className="font-semibold text-ink/90">
            Como chegar
          </h2>
          <address className="not-italic">
            Rodovia MG 443, km 7
            <br className="max-sm:hidden" />
            <span className="sm:hidden"> · </span>
            Fazenda do Cadete
            <br className="max-sm:hidden" />
            <span className="sm:hidden"> · </span>
            Ouro Branco · Minas Gerais
          </address>
        </section>

        <nav aria-labelledby="rodape-cursos" className="space-y-0.5 sm:space-y-1">
          <h2 id="rodape-cursos" className="font-semibold text-ink/90">
            Cursos CAP/UFSJ
          </h2>
          <ul className="space-y-0 sm:space-y-1">
            {CURSOS.map((c) => (
              <li key={c.href}>
                <a
                  href={c.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={LINK}
                >
                  {c.nome}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-labelledby="rodape-links" className="space-y-0.5 sm:space-y-1">
          <h2 id="rodape-links" className="font-semibold text-ink/90">
            Links úteis
          </h2>
          <ul className="space-y-0 sm:space-y-1">
            <li>
              <a
                href="https://ufsj.edu.br"
                target="_blank"
                rel="noopener noreferrer"
                className={LINK}
              >
                Portal da UFSJ
              </a>
            </li>
            <li>
              <a
                href="https://ufsj.edu.br/cap/"
                target="_blank"
                rel="noopener noreferrer"
                className={LINK}
              >
                Campus Alto Paraopeba
              </a>
            </li>
            <li>
              <a
                href="https://sigaa.ufsj.edu.br"
                target="_blank"
                rel="noopener noreferrer"
                className={LINK}
              >
                SIGAA
              </a>
            </li>
            <li>
              <Link href="/inicio" className={LINK}>
                Acesso restrito (coordenações)
              </Link>
            </li>
          </ul>
        </nav>
      </div>

      <div className="border-t border-ufsj-gray/20">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-1.5 sm:px-6 sm:py-2">
          <p className="text-[11px] leading-snug text-ink/60">
            © {new Date().getFullYear()} UFSJ — Universidade Federal de São João
            del-Rei · Campus Alto Paraopeba. Informações extraídas dos Projetos
            Pedagógicos de Curso (PPC) vigentes.
          </p>
          <BotaoGithub />
        </div>
      </div>
    </footer>
  );
}
