import {
  DisciplinasPagina,
  type DisciplinasSearchParams,
} from "./disciplinas-pagina";


export const metadata = { title: "Disciplinas" };

export const dynamic = "force-dynamic";

export default function DisciplinasPage({
  searchParams,
}: {
  searchParams: Promise<DisciplinasSearchParams>;
}) {
  return <DisciplinasPagina searchParams={searchParams} />;
}
