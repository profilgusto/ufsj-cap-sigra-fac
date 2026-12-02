"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Enquanto houver programação pendente, agenda um `router.refresh()` para o
 * instante marcado. Como a efetivação da janela é preguiçosa no servidor (ver
 * lib/semestre.ts), o refresh re-renderiza o cartão já com a janela
 * aberta/fechada e sem programação — atualizando o chip, o toggle e o bloco
 * "programar abertura" sem exigir recarga manual da página.
 */
export function EfetivacaoAutomatica({
  programadoEm,
}: {
  programadoEm: Date | null;
}) {
  const router = useRouter();
  const alvo = programadoEm?.getTime() ?? null;

  useEffect(() => {
    if (alvo == null) return;
    // +1s de folga para o horário já ter passado no relógio do servidor.
    const atraso = alvo - Date.now() + 1000;
    // setTimeout satura acima de ~24,8 dias; um horário tão distante não vale
    // agendar (o refresh só é útil para quem está com a página aberta agora).
    if (atraso > 2_147_483_647) return;
    const t = setTimeout(() => router.refresh(), Math.max(atraso, 0));
    return () => clearTimeout(t);
  }, [alvo, router]);

  return null;
}
