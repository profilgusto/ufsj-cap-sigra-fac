"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { bloquearSePendente } from "@/components/guarda-alteracoes";

export type CursoSeletorOpcao = { sigla: string; nome: string };

const CHAVE = "fac:curso";

/**
 * Seletor de curso das páginas multi-curso: navega para `?curso=<sigla>`
 * preservando os demais query params (padrão do SeletorSemestre de
 * /professores, mantendo as páginas como Server Components).
 */
export function SeletorCurso({
  cursos,
  siglaAtiva,
}: {
  cursos: CursoSeletorOpcao[];
  siglaAtiva: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Antes do early return: hooks não podem ficar sob condição.
  useCursoPersistido(cursos, siglaAtiva);

  if (cursos.length <= 1) return null;

  function trocar(sigla: string) {
    if (bloquearSePendente()) return;
    const params = new URLSearchParams(searchParams.toString());
    params.set("curso", sigla);
    // Troca de curso invalida seleções dependentes dele (ex.: ?semestre=).
    params.delete("semestre");
    router.push(`${pathname}?${params.toString()}`);
  }

  return (
    <label className="flex w-full items-center gap-2 text-sm text-ufsj-gray sm:w-auto">
      <span>Curso:</span>
      <select
        id="seletor-curso"
        name="curso"
        value={siglaAtiva}
        onChange={(e) => trocar(e.target.value)}
        className="min-w-0 flex-1 rounded border border-ufsj-gray/40 px-3 py-1.5 text-ink max-sm:min-h-10 sm:flex-none"
      >
        {cursos.map((c) => (
          <option key={c.sigla} value={c.sigla}>
            {c.nome}
          </option>
        ))}
      </select>
    </label>
  );
}

/**
 * Guarda o curso escolhido e o reaplica nas demais páginas: quem enxerga
 * vários cursos (admin, coordenação SIGRA) escolhe uma vez e o sistema inteiro
 * passa a abrir naquele curso, até que troque de novo.
 *
 * Como o curso é resolvido no servidor a partir de `?curso=<sigla>`, restaurar
 * significa reescrever a URL — mesma mecânica dos filtros da inscrição
 * periódica. Ao entrar numa página sem o parâmetro, o valor salvo entra por
 * `replace` (sem empilhar histórico, para o botão Voltar não recair na URL sem
 * curso). Com `?curso=` na URL ele vence — link compartilhado ou clique no
 * seletor — e passa a ser o valor salvo.
 *
 * Fica aqui, e não nas páginas, porque onde o seletor não aparece também não
 * há escolha a preservar: a coordenação de curso está travada no próprio.
 */
function useCursoPersistido(
  cursos: CursoSeletorOpcao[],
  siglaAtiva: string,
): void {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // `cursos` é um array novo a cada render; as siglas em texto dão uma
  // dependência estável para o efeito.
  const siglas = cursos.map((c) => c.sigla).join(",");

  useEffect(() => {
    const naUrl = searchParams.get("curso");
    if (naUrl === null) {
      const salvo = ler();
      // Curso desativado desde então (ou storage adulterado): descarta.
      if (salvo !== undefined && siglas.split(",").includes(salvo)) {
        if (salvo !== siglaAtiva) {
          const params = new URLSearchParams(searchParams.toString());
          params.set("curso", salvo);
          // Como em `trocar`: o semestre pertencia ao curso anterior.
          params.delete("semestre");
          router.replace(`${pathname}?${params.toString()}`, { scroll: false });
          // O efeito roda de novo com a URL restaurada e grava a partir dela.
          return;
        }
      }
    }

    gravar(siglaAtiva);
  }, [searchParams, pathname, router, siglaAtiva, siglas]);
}

function ler(): string | undefined {
  try {
    const bruto = window.localStorage.getItem(CHAVE);
    if (bruto === null) return undefined;
    const valor: unknown = JSON.parse(bruto);
    return typeof valor === "string" ? valor : undefined;
  } catch {
    // localStorage indisponível (modo privado) ou JSON inválido: ignora.
    return undefined;
  }
}

function gravar(sigla: string): void {
  try {
    window.localStorage.setItem(CHAVE, JSON.stringify(sigla));
  } catch {
    // Sem persistência disponível: a escolha vale só nesta navegação.
  }
}
