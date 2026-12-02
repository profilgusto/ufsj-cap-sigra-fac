"use client";

import { useState } from "react";
import { createPortal } from "react-dom";

/**
 * Envolve um controle desabilitado e mostra, junto ao cursor, o motivo de ele
 * estar assim — um elemento `disabled` não dispara eventos de mouse, então quem
 * escuta o hover é este `<span>` (o controle interno fica com
 * `pointer-events: none`). A dica é portada para o `<body>` para não ser cortada
 * pelo `overflow` de tabelas e cabeçalhos.
 *
 * `aviso` nulo silencia a dica sem tirar o wrapper da árvore — útil quando o
 * controle envolvido alterna entre habilitado e desabilitado e remontá-lo
 * atrapalharia (um `<form>` no meio do envio, por exemplo).
 */
export function DicaHover({
  aviso,
  className,
  children,
}: {
  /** Motivo mostrado no hover; `null` não mostra dica alguma. */
  aviso: React.ReactNode | null;
  className?: string;
  children: React.ReactNode;
}) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);

  return (
    <span
      className={className ?? "inline-flex cursor-not-allowed"}
      onMouseMove={(e) => setPos({ x: e.clientX, y: e.clientY })}
      onMouseLeave={() => setPos(null)}
    >
      {children}
      {aviso != null &&
        pos !== null &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="tooltip"
            className="pointer-events-none fixed z-50 max-w-xs rounded-md border border-ufsj-gray/30 bg-card px-2.5 py-1.5 text-xs text-ink shadow-lg"
            style={{ left: pos.x + 14, top: pos.y + 14 }}
          >
            {aviso}
          </div>,
          document.body,
        )}
    </span>
  );
}
