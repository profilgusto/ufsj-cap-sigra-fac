import Link from "next/link";

export const metadata = { title: "Verificação expirada" };

// Token de verificação inválido/expirado: responde 404 com a orientação ao aluno.
export default function NotFound() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-24 text-center">
      <h1 className="text-2xl font-bold text-ufsj-red">Verificação expirada</h1>
      <p className="mt-3 text-ufsj-gray">
        Este link não é mais válido. Verifique seu e-mail novamente para acessar o
        formulário.
      </p>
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
