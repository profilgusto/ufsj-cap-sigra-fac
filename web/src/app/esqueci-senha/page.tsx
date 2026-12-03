import Link from "next/link";
import { Topbar } from "@/components/topbar";
import { EsqueciSenhaForm } from "./esqueci-senha-form";


export const metadata = { title: "Esqueci minha senha" };

export default function EsqueciSenhaPage() {
  return (
    <main className="flex-1">
      <Topbar
        titulo="Esqueci minha senha"
        subtitulo={null}
        sobretitulo="UFSJ — Campus Alto Paraopeba"
      />

      <div className="mx-auto max-w-md px-6 py-8">
        <p className="mb-4 text-sm text-ufsj-gray">
          Informe o e-mail da sua conta. Se ele estiver cadastrado, você
          receberá um link para redefinir a senha (válido por 1 hora).
        </p>
        <EsqueciSenhaForm />
        <p className="mt-4 text-center text-sm">
          <Link href="/login" className="text-ufsj-red underline hover:opacity-80">
            ← Voltar ao login
          </Link>
        </p>
      </div>
    </main>
  );
}
