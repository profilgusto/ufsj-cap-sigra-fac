"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

const CHAVE = "fac:inscricoes:filtros";

type FiltrosSalvos = { status?: string; tipo?: string };

/**
 * Mantém os filtros de status/tipo entre visitas à página. Diferente das
 * demais preferências da tabela, estes vivem na URL (`?status=&tipo=`) porque
 * são aplicados na query do servidor — então o que se guarda são os próprios
 * parâmetros, e restaurar significa reescrever a URL.
 *
 * Ao montar sem nenhum dos dois parâmetros na URL (entrada "limpa" na página),
 * reaplica o último filtro salvo via `replace` — sem empilhar histórico, para
 * o botão Voltar não cair de novo na URL sem filtros. Com parâmetros na URL,
 * eles vencem (link compartilhado, chip clicado) e passam a ser o valor salvo.
 *
 * "Todos" nas duas categorias omite os parâmetros: salva-se a ausência, e a
 * próxima visita começa igualmente sem filtro.
 */
export function useFiltrosPersistidos(): void {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const jaRestaurou = useRef(false);

  useEffect(() => {
    const atual: FiltrosSalvos = {
      status: searchParams.get("status") ?? undefined,
      tipo: searchParams.get("tipo") ?? undefined,
    };

    if (!jaRestaurou.current) {
      jaRestaurou.current = true;
      if (atual.status === undefined && atual.tipo === undefined) {
        const salvo = ler();
        if (salvo && (salvo.status !== undefined || salvo.tipo !== undefined)) {
          const params = new URLSearchParams(searchParams.toString());
          if (salvo.status !== undefined) params.set("status", salvo.status);
          if (salvo.tipo !== undefined) params.set("tipo", salvo.tipo);
          router.replace(`${pathname}?${params.toString()}`, { scroll: false });
          // O efeito roda de novo com a URL restaurada e grava a partir dela.
          return;
        }
      }
    }

    gravar(atual);
  }, [searchParams, pathname, router]);
}

function ler(): FiltrosSalvos | undefined {
  try {
    const bruto = window.localStorage.getItem(CHAVE);
    if (bruto === null) return undefined;
    const valor: unknown = JSON.parse(bruto);
    if (!valor || typeof valor !== "object") return undefined;
    const { status, tipo } = valor as Record<string, unknown>;
    return {
      status: typeof status === "string" ? status : undefined,
      tipo: typeof tipo === "string" ? tipo : undefined,
    };
  } catch {
    // localStorage indisponível (modo privado) ou JSON inválido: ignora.
    return undefined;
  }
}

function gravar(filtros: FiltrosSalvos): void {
  try {
    window.localStorage.setItem(CHAVE, JSON.stringify(filtros));
  } catch {
    // Sem persistência disponível: os filtros valem só nesta sessão.
  }
}
