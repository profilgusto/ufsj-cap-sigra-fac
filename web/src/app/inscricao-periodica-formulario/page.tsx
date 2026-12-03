import { Topbar } from "@/components/topbar";
import { listarCursos } from "@/lib/cursos";
import { semestresAtivos } from "@/lib/semestre";
import { DOMINIO_ALUNO } from "@/lib/solicitacoes";
import { VerificacaoEmail } from "./verificacao-email";


export const metadata = { title: "Inscrição periódica" };

export const dynamic = "force-dynamic";

export default async function InscricaoPage() {
  // A página é única para todos os cursos: o curso do discente é detectado
  // após a verificação do email (ou escolhido manualmente). Basta que algum
  // curso esteja com a janela aberta para o fluxo começar.
  const [ativos, cursos] = await Promise.all([
    semestresAtivos(),
    listarCursos(),
  ]);
  const cursosPorId = new Map(cursos.map((c) => [c.id, c]));
  const abertos = ativos.filter(
    (s) => s.inscricoesAbertas && cursosPorId.has(s.cursoId),
  );
  const aberta = abertos.length > 0;

  return (
    <main className="flex-1">
      <Topbar
        titulo="Inscrição periódica - formulário para casos omissos"
        subtitulo={null}
        sobretitulo="UFSJ — Campus Alto Paraopeba"
      />

      <div className="mx-auto max-w-2xl px-6 py-8">
        {aberta ? (
          <>
            <p className="text-sm text-ufsj-gray">
              Formulário para <strong>casos omissos</strong> da inscrição
              periódica (quebra de pré-requisito, extrapolação de carga
              horária etc.). A inscrição deve ser realizada, inicialmente,
              pelo SIGAA — use este formulário apenas para casos excepcionais.
            </p>
            <p className="mt-2 text-sm text-ufsj-gray">
              Para começar, informe seu e-mail institucional de discente. Você
              receberá um código de verificação para acessar o formulário. O
              seu curso é identificado automaticamente pela lista de alunos.
            </p>
            <div className="mt-4 flex items-start gap-3 rounded-lg border border-ufsj-red/30 bg-ufsj-red/5 px-4 py-3">
              <svg
                aria-hidden="true"
                viewBox="0 0 20 20"
                fill="currentColor"
                className="mt-0.5 h-5 w-5 flex-none text-ufsj-red"
              >
                <path
                  fillRule="evenodd"
                  d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z"
                  clipRule="evenodd"
                />
              </svg>
              <div className="text-sm text-ufsj-red">
                <p>
                  São aceitos somente os e-mails institucionais de discente, com
                  o final <strong>{DOMINIO_ALUNO}</strong>.
                </p>
                <p className="mt-2">
                  Caso esteja com dificuldades de acesso a seu e-mail
                  institucional, contate o NTInf-CAP pelo email{" "}
                  <strong>ntinf_cap@ufsj.edu.br</strong> ou telefone{" "}
                  <strong>(31) 3749-7321</strong>{" "}
                  (mais informações no site{" "}
                  <a
                    href="https://www.ntinf.ufsj.edu.br/index.php/catalogo-de-servicos/suporte-ao-e-mail-institucional-de-discentes"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline hover:opacity-80"
                  >
                    NTInf — e-mail institucional de discentes
                  </a>
                  ).
                </p>
              </div>
            </div>
            <div className="mt-6">
              <VerificacaoEmail />
            </div>
          </>
        ) : (
          <div className="rounded-lg border border-ufsj-gray/30 bg-card px-6 py-10 text-center shadow-sm">
            <h2 className="text-lg font-bold text-ufsj-red">
              O prazo de solicitações não está aberto
            </h2>
            <p className="mt-3 text-sm text-ufsj-gray">
              Este formulário só aceita solicitações durante o prazo de
              inscrições em disciplinas. Em caso de dúvida, contate a
              coordenação do seu curso.
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
