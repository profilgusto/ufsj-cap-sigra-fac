import { notFound } from "next/navigation";
import { Topbar } from "@/components/topbar";
import { verificarTokenRedefinicaoSenha } from "@/lib/token";
import { RedefinirSenhaForm } from "./redefinir-senha-form";


export const metadata = { title: "Definir senha" };

export const dynamic = "force-dynamic";

export default async function RedefinirSenhaPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const usuarioId = await verificarTokenRedefinicaoSenha(token);
  if (!usuarioId) notFound();

  return (
    <main className="flex-1">
      <Topbar
        titulo="FAC - Definir senha"
        subtitulo={
          <h2 className="font-normal max-sm:hidden">Ferramentas de Apoio à Coordenação</h2>
        }
        semMenuUsuario
      />

      <div className="mx-auto max-w-md px-6 py-8">
        <RedefinirSenhaForm token={token} />
      </div>
    </main>
  );
}
