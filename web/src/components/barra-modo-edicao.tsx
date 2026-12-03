"use client";

import { useState, type ReactNode } from "react";
import { EditIcon, useEditMode } from "@/components/edit-mode";
import { BotaoFechar } from "@/components/botao-fechar";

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
  acoesDireita,
  onFechar,
  aberto,
  compacta = false,
}: {
  /** Quem não pode editar nunca vê a barra (nem o switch na topbar). */
  podeEditar: boolean;
  /** Botões de funcionalidades, ao lado do título "Modo edição". */
  children?: ReactNode;
  /** Orientação sobre o que o modo edição libera nesta página. */
  descricao?: ReactNode;
  /** Painéis expansíveis (`Colapsavel`) abaixo da linha de botões. */
  paineis?: ReactNode;
  /** Botões alinhados à direita, logo à esquerda de "Fechar modo edição". */
  acoesDireita?: ReactNode;
  /** Substitui o fechamento padrão (desligar o modo edição). */
  onFechar?: () => void;
  /**
   * Controla a abertura no lugar do modo edição global — para barras locais a
   * um bloco da página (ex.: /graduacao), cada qual com seu próprio lápis.
   */
  aberto?: boolean;
  /** Barra local: caixa com borda própria, em vez da faixa de largura total. */
  compacta?: boolean;
}) {
  const { enabled, toggle } = useEditMode();

  return (
    <Colapsavel aberto={aberto ?? (podeEditar && enabled)}>
      <div
        className={
          compacta
            ? "rounded-lg border border-ufsj-gray/30 bg-card"
            : "border-b border-ufsj-gray/30 bg-card"
        }
      >
        <div
          className={`relative flex flex-wrap items-center gap-3 py-3 ${
            compacta ? "pl-4 pr-12" : "mx-auto max-w-6xl pl-6 pr-14"
          }`}
        >
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
            <EditIcon className="h-4 w-4" />
            Modo edição
          </span>
          {children}
          {descricao && (
            <span className="text-sm text-ufsj-gray">{descricao}</span>
          )}
          {acoesDireita && (
            <div className="ml-auto flex items-center gap-3">{acoesDireita}</div>
          )}
          {/* Fixo no topo-direita da barra, mesmo quando a linha quebra. */}
          <BotaoFechar
            rotulo="Fechar modo edição"
            onClick={onFechar ?? toggle}
            className={`absolute top-3 ${compacta ? "right-4" : "right-6"}`}
          />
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
