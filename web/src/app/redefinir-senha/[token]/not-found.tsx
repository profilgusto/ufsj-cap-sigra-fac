import Link from "next/link";
import { Topbar } from "@/components/topbar";

export const metadata = { title: "Link inválido" };

// Link de redefinição inválido/expirado: responde 404 com a orientação.
export default function NotFound() {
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
      </div>
    </main>
  );
}
