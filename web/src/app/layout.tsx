import type { Metadata } from "next";
import Link from "next/link";
import Script from "next/script";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "FAC - Ferramentas de Apoio à Coordenação - UFSJ / Campus Alto Paraopeba",
    template: "%s - FAC",
  },
  description:
    "Central de apoio às coordenações dos cursos do Campus Alto Paraopeba da UFSJ",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className="h-full antialiased" suppressHydrationWarning>
      <head>
        {/* Aplica o tema antes da pintura para evitar flash de cor incorreta.
            Usa a preferência salva; na ausência, segue o sistema.
            `beforeInteractive` injeta fora da árvore React normal — evita o
            aviso do React sobre <script> renderizado por um componente. */}
        <Script id="tema-inicial" strategy="beforeInteractive">
          {`(function(){try{var t=localStorage.getItem("tema");if(!t){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";}document.documentElement.setAttribute("data-theme",t);}catch(e){}})();`}
        </Script>
      </head>
      <body className="min-h-full flex flex-col">
        {children}
        <footer className="px-6 py-4 text-center text-xs text-ufsj-gray">
          <Link href="/privacidade" className="underline hover:opacity-80">
            Aviso de Privacidade
          </Link>
        </footer>
      </body>
    </html>
  );
}
