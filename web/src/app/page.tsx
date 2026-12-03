import {
  DisciplinasPagina,
  type DisciplinasSearchParams,
} from "./disciplinas/disciplinas-pagina";


// O template do layout não vale para a página do mesmo segmento (raiz).
export const metadata = { title: "Portal público - FAC" };

export const dynamic = "force-dynamic";

/**
 * Portal público (sem login): as "Disciplinas" em somente leitura,
 * abrindo no mapa curricular. A área de trabalho fica em `/inicio`; quem já
 * está logado também pode ver o portal público (sem redirecionamento).
 */
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<DisciplinasSearchParams>;
}) {
  return <DisciplinasPagina searchParams={searchParams} publico />;
}
