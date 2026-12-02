import { and, desc, eq } from "drizzle-orm";
import Link from "next/link";
import { Topbar } from "@/components/topbar";
import { db, tables } from "@/db";
import { cursoPorId, listarCursos } from "@/lib/cursos";
import { buscarDiscentePorEmail } from "@/lib/discente";
import { listarDisciplinasOpcoes } from "@/lib/disciplinas-opcoes";
import { semestreAtivo } from "@/lib/semestre";
import { verificarTokenInscricao } from "@/lib/token";
import { FormularioSolicitacao } from "./formulario-solicitacao";

export const dynamic = "force-dynamic";

function Invalido({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <main className="mx-auto max-w-2xl px-6 py-24 text-center">
      <h1 className="text-2xl font-bold text-ufsj-red">{titulo}</h1>
      <p className="mt-3 text-ufsj-gray">{texto}</p>
      <p className="mt-6">
        <Link
          href="/inscricao-periodica-formulario"
          className="text-sm text-ufsj-red underline hover:opacity-80"
        >
          Voltar ao início →
        </Link>
      </p>
    </main>
  );
}

export default async function FormularioPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  const verificado = await verificarTokenInscricao(token);
  if (!verificado)
    return (
      <Invalido
        titulo="Verificação expirada"
        texto="Este link não é mais válido. Verifique seu email novamente para acessar o formulário."
      />
    );
  const { email } = verificado;

  // Identifica o discente na lista sincronizada do SIGAA para preencher e
  // travar nome e matrícula. Se não constar (ex.: email de teste), o
  // formulário pede esses dados manualmente. Se o espelho conhecer o discente
  // com curso diferente do token (sincronização posterior), o espelho manda.
  const discente = await buscarDiscentePorEmail(email);
  const cursoId = discente?.cursoId ?? verificado.cursoId;
  const curso = await cursoPorId(cursoId);
  if (!curso)
    return (
      <Invalido
        titulo="Curso não encontrado"
        texto="Verifique seu email novamente para acessar o formulário."
      />
    );

  const ativo = await semestreAtivo(curso.id);
  if (!ativo || !ativo.inscricoesAbertas)
    return (
      <Invalido
        titulo="Período encerrado"
        texto={`O período de solicitações de inscrição de ${curso.nome} não está mais aberto.`}
      />
    );

  const disciplinas = await listarDisciplinasOpcoes(curso.id);
  // Cursos do CAP ofertantes de optativas: todos menos o do discente.
  const cursosOptativas = (await listarCursos())
    .filter((c) => c.id !== curso.id)
    .map((c) => c.nome);

  // Solicitações que este email já enviou no semestre ativo. Como o mesmo link
  // permite registrar um pedido por tipo, ao recarregar a página avisamos o que
  // já foi enviado para evitar duplicatas acidentais.
  const jaEnviadas = await db
    .select({
      protocolo: tables.solicitacao.protocolo,
      tipo: tables.solicitacao.tipo,
      tipoOutro: tables.solicitacao.tipoOutro,
    })
    .from(tables.solicitacao)
    .where(
      and(
        eq(tables.solicitacao.email, email),
        eq(tables.solicitacao.semestreId, ativo.id),
      ),
    )
    .orderBy(desc(tables.solicitacao.criadoEm));

  return (
    <main className="flex-1">
      <Topbar
        titulo={`Inscrição Periódica — ${ativo.ano}/${ativo.numero}`}
        subtitulo="Formulário para casos excepcionais"
        sobretitulo={`${curso.nome} — UFSJ`}
      />

      <div className="mx-auto max-w-2xl px-4 py-6 sm:px-6 sm:py-8">
        <p className="rounded border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Este formulário é apenas para <strong>casos excepcionais</strong>. A
          inscrição deverá ser realizada, inicialmente, pelo SIGAA. Registre
          uma solicitação para <strong>cada</strong> tipo de pedido.
        </p>
        <div className="mt-6">
          <FormularioSolicitacao
            token={token}
            email={email}
            discente={discente}
            disciplinas={disciplinas}
            cursosOptativas={cursosOptativas}
            jaEnviadas={jaEnviadas}
          />
        </div>
      </div>
    </main>
  );
}
