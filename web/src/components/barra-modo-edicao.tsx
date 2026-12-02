"use client";

import { useState, type ReactNode } from "react";
import { EditIcon, useEditMode } from "@/components/edit-mode";
import { Botao } from "@/components/botao";

/**
 * Barra do modo edição, exibida logo abaixo da topbar: expande (com animação
 * de altura) quando o modo edição está ativo e abriga os botões das
 * funcionalidades de escrita da página (`children`) e, opcionalmente, um texto
 * de orientação (`descricao`). É o esqueleto comum às páginas com modo edição;
 * /professores a estende com seus próprios painéis (cadastro, edição, exclusão).
 */
export function BarraModoEdicao({
  podeEditar,
  children,
  descricao,
  paineis,
  onFechar,
}: {
  /** Quem não pode editar nunca vê a barra (nem o switch na topbar). */
  podeEditar: boolean;
  /** Botões de funcionalidades, ao lado do título "Modo edição". */
  children?: ReactNode;
  /** Orientação sobre o que o modo edição libera nesta página. */
  descricao?: ReactNode;
  /** Painéis expansíveis (`Colapsavel`) abaixo da linha de botões. */
  paineis?: ReactNode;
  /** Substitui o fechamento padrão (desligar o modo edição). */
  onFechar?: () => void;
}) {
  const { enabled, toggle } = useEditMode();

  return (
    <Colapsavel aberto={podeEditar && enabled}>
      <div className="border-b border-ufsj-gray/30 bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-6 py-3">
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
            <EditIcon className="h-4 w-4" />
            Modo edição
          </span>
          {children}
          {descricao && (
            <span className="text-sm text-ufsj-gray">{descricao}</span>
          )}
          <Botao tamanho="xs" className="ml-auto" onClick={onFechar ?? toggle}>
            Fechar modo edição
          </Botao>
        </div>
        {paineis}
      </div>
    </Colapsavel>
  );
}

/**
 * Bloco que expande/retrai com animação de altura. Durante a animação (e
 * fechado) corta o conteúdo; totalmente aberto, libera o overflow para que
 * listas suspensas não sejam cortadas.
 */
export function Colapsavel({
  aberto,
  children,
}: {
  aberto: boolean;
  children: ReactNode;
}) {
  const [livre, setLivre] = useState(false);
  // Ao mudar `aberto`, volta a cortar até a transição terminar.
  const [anterior, setAnterior] = useState(aberto);
  if (anterior !== aberto) {
    setAnterior(aberto);
    setLivre(false);
  }

  return (
    <div
      className={`grid transition-[grid-template-rows] duration-200 ease-out ${
        aberto ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
      }`}
      aria-hidden={!aberto}
      inert={!aberto}
      onTransitionEnd={(e) => {
        if (e.target === e.currentTarget && aberto) setLivre(true);
      }}
    >
      <div
        className={`min-h-0 ${aberto && livre ? "overflow-visible" : "overflow-hidden"}`}
      >
        {children}
      </div>
    </div>
  );
}
