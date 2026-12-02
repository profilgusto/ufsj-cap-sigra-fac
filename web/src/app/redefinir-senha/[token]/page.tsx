import Link from "next/link";
import { Topbar } from "@/components/topbar";
import { verificarTokenRedefinicaoSenha } from "@/lib/token";
import { RedefinirSenhaForm } from "./redefinir-senha-form";

export const dynamic = "force-dynamic";

export default async function RedefinirSenhaPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const usuarioId = await verificarTokenRedefinicaoSenha(token);

  return (
    <main className="flex-1">
      <Topbar
        titulo="FAC · Definir senha"
        subtitulo={
          <h2 className="font-normal">Ferramentas de Apoio à Coordenação</h2>
        }
        semMenuUsuario
      />

      <div className="mx-auto max-w-md px-6 py-8">
        {usuarioId ? (
          <RedefinirSenhaForm token={token} />
        ) : (
          <div className="rounded-lg border border-ufsj-gray/30 bg-card px-6 py-10 text-center shadow-sm">
            <h2 className="text-lg font-bold text-ufsj-red">
              Link inválido ou expirado
            </h2>
            <p className="mt-3 text-sm text-ufsj-gray">
              Solicite um novo link em{" "}
              <Link
                href="/esqueci-senha"
                className="text-ufsj-red underline hover:opacity-80"
              >
                Esqueci minha senha
              </Link>
              .
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
