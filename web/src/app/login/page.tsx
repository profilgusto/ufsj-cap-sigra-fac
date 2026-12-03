import { redirect } from "next/navigation";
import { Topbar } from "@/components/topbar";
import { getUsuarioSessao } from "@/lib/auth";
import { LoginForm } from "./login-form";


export const metadata = { title: "Entrar" };

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ voltar?: string; redefinida?: string }>;
}) {
  const { voltar, redefinida } = await searchParams;

  // Já logado: não faz sentido ver o login.
  if (await getUsuarioSessao()) redirect("/inicio");

  return (
    <main className="flex-1">
      <Topbar
        titulo="FAC - Entrar"
        subtitulo={null}
        sobretitulo="UFSJ — Campus Alto Paraopeba"
      />

      <div className="mx-auto max-w-md px-6 py-8">
        {redefinida && (
          <p className="mb-4 rounded-lg border border-ufsj-gray/30 bg-card px-4 py-3 text-sm shadow-sm">
            Senha redefinida com sucesso. Entre com a nova senha.
          </p>
        )}
        <LoginForm voltar={voltar} />
      </div>
    </main>
  );
}
