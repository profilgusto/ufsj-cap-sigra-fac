import Link from "next/link";
import { RodapeFacSessao } from "@/components/rodape-fac";
import { Topbar } from "@/components/topbar";
import { hojeBrasilia } from "@/lib/brasilia";
import { CalendarioAcademico } from "./calendario";

export const metadata = { title: "Calendário Acadêmico" };

export const dynamic = "force-dynamic";

export default function CalendarioAcademicoPage() {
  return (
    <>
      <main className="flex-1">
        <Topbar
          titulo="FAC - Calendário Acadêmico"
          subtitulo={
            <Link href="/inicio" className="hover:underline">
              ← Início
            </Link>
          }
        />
        <CalendarioAcademico hoje={hojeBrasilia()} />
      </main>
      <RodapeFacSessao />
    </>
  );
}
