"use client";

import { useState } from "react";

/** Ícone de funil do chip de filtros. */
export function IconeFunil() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
    >
      <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
    </svg>
  );
}

/** Ícone de elo de corrente do chip que controla a coluna de link. */
function IconeLink() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
    >
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </svg>
  );
}

/** Ícone de caneta do chip que controla a coluna de assinatura. */
function IconeCaneta() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
    >
      <path d="M12 19h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z" />
    </svg>
  );
}

/** Ícone de lupa do chip de busca. */
export function IconeLupa() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
    >
      <circle cx="11" cy="11" r="7" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}

/** Chip da barra de título que expande/contrai uma área abaixo. */
export function ChipToggle({
  rotulo,
  icone,
  aberto,
  destacado,
  onClick,
}: {
  rotulo: string;
  icone: React.ReactNode;
  /** Se a área correspondente está expandida (controla `aria-expanded`). */
  aberto: boolean;
  /** Se há algo aplicado (filtro/busca) — mantém o chip destacado mesmo fechado. */
  destacado: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={aberto}
      aria-label={rotulo}
      title={rotulo}
      className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
        aberto || destacado
          ? "border-ufsj-gray bg-ufsj-gray font-bold text-surface"
          : "border-ufsj-gray/40 dark:border-ufsj-gray/60 text-ufsj-gray hover:border-ufsj-gray hover:text-ink"
      }`}
    >
      {icone}
      {rotulo}
    </button>
  );
}

/** Área expansível (mesma animação do `PainelExpansivel`) para layouts fora de
 *  tabela — revelada por um `ChipToggle` colocado em outro lugar do cabeçalho. */
export function PainelExpansivelDiv({
  expandido,
  children,
}: {
  expandido: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`grid transition-[grid-template-rows] duration-300 ease-out ${
        expandido ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
      }`}
    >
      <div className="overflow-hidden">
        <div className={expandido ? "border-t border-ufsj-gray/20 px-4 py-4" : "px-4"}>
          {children}
        </div>
      </div>
    </div>
  );
}

/** Linha `<td>` com a área expansível revelada por um chip. */
function PainelExpansivel({
  colSpan,
  expandido,
  children,
}: {
  colSpan: number;
  expandido: boolean;
  children: React.ReactNode;
}) {
  return (
    <tr>
      <td
        colSpan={colSpan}
        className={`px-4 ${expandido ? "border-b border-ufsj-gray/20" : ""}`}
      >
        <div
          className={`grid transition-[grid-template-rows] duration-300 ease-out ${
            expandido ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
          }`}
        >
          <div className="overflow-hidden">
            <div className="py-4">{children}</div>
          </div>
        </div>
      </td>
    </tr>
  );
}

/**
 * Linha de título de uma tabela com chips à direita que expandem/contraem
 * áreas entre o título e o cabeçalho das colunas. O chip "Filtros" é sempre
 * exibido (área em `children`); um chip de busca é adicionado à esquerda dele
 * quando `busca` é informado. Renderiza pares de `<tr>`, então deve viver
 * dentro de um `<thead>`.
 */
export function FiltrosToggle({
  titulo,
  colSpan,
  ativo,
  children,
  coluna,
  busca,
  assinatura,
  menu,
  buscaTitulo,
  abrirFiltros,
  aoFecharFiltros,
  tituloDestacado,
}: {
  /** Barra de título com fundo da marca e texto branco, alinhado à esquerda. */
  tituloDestacado?: boolean;
  /** Chamado quando o usuário recolhe a área de filtros pelo chip "Filtros". */
  aoFecharFiltros?: () => void;
  /**
   * Sinal para expandir a área de filtros por fora: cada vez que o número muda,
   * a área abre (como se o chip "Filtros" tivesse sido clicado).
   */
  abrirFiltros?: number;
  /** Texto/elemento exibido no centro da barra de título. */
  titulo: React.ReactNode;
  /** Número de colunas da tabela — para os `colSpan` das linhas geradas. */
  colSpan: number;
  /** Se há algum filtro aplicado — destaca o chip e abre a área por padrão. */
  ativo: boolean;
  children: React.ReactNode;
  /**
   * Chip opcional que liga/desliga a visibilidade de uma coluna. Fica à
   * esquerda do chip de assinatura; o estado é do pai. Se `children` for informado,
   * uma área expansível acompanha a visibilidade da coluna.
   */
  coluna?: {
    /** Rótulo do chip (ex.: "Link preenchimento"). */
    rotulo: string;
    /** Se a coluna está visível — mantém o chip destacado. */
    visivel: boolean;
    /** Alterna a visibilidade da coluna. */
    onToggle: () => void;
    /** Conteúdo opcional da área revelada junto com a coluna. */
    children?: React.ReactNode;
  };
  /** Chip/área de busca opcional, à esquerda do chip de filtros. */
  busca?: {
    /** Rótulo do chip (ex.: "Busca discente"). */
    rotulo: string;
    /** Se há termo de busca ativo — destaca o chip e abre a área por padrão. */
    ativo: boolean;
    /** Conteúdo da área de busca (o campo de digitação). */
    children: React.ReactNode;
  };
  /**
   * Chip opcional que liga/desliga a coluna de assinatura, à direita do chip de
   * coluna. Se `children` for informado, uma área expansível acompanha a
   * visibilidade da coluna.
   */
  assinatura?: {
    /** Rótulo do chip (ex.: "Assinatura"). */
    rotulo: string;
    /** Se a coluna está visível — mantém o chip destacado. */
    visivel: boolean;
    /** Alterna a visibilidade da coluna. */
    onToggle: () => void;
    /** Conteúdo opcional da área revelada junto com a coluna. */
    children?: React.ReactNode;
  };
  /** Elemento opcional (ex.: menu kebab) colocado à direita do chip "Filtros". */
  menu?: React.ReactNode;
  /** Elemento opcional (ex.: `BuscaExpansivel`) colocado logo à esquerda do chip "Filtros". */
  buscaTitulo?: React.ReactNode;
}) {
  // `null` = ninguém mexeu no chip ainda, então a área acompanha `ativo` —
  // inclusive quando os filtros salvos são reaplicados depois da montagem
  // (ver filtros-persistidos), que reescreve a URL sem remontar a tabela.
  const [abertoFiltros, setAbertoFiltros] = useState<boolean | null>(null);
  const filtrosExpandido = abertoFiltros ?? ativo;
  // Abertura pedida pelo pai: ajusta o estado durante o render, ao notar que o
  // sinal mudou (sem efeito, que causaria um render a mais).
  const [sinalVisto, setSinalVisto] = useState(abrirFiltros);
  if (sinalVisto !== abrirFiltros) {
    setSinalVisto(abrirFiltros);
    setAbertoFiltros(true);
  }

  const [abertoBusca, setAbertoBusca] = useState<boolean | null>(null);
  const buscaExpandido = busca ? (abertoBusca ?? busca.ativo) : false;

  return (
    <>
      <tr>
        <th
          colSpan={colSpan}
          className={`relative border-b border-ufsj-gray/20 px-4 py-3 text-left text-base font-semibold ${
            tituloDestacado ? "bg-titulo-tabela text-ink" : "text-ufsj-gray"
          }`}
        >
          {titulo}
          <div className="absolute right-4 top-1/2 flex -translate-y-1/2 items-center gap-1.5">
            {busca && (
              <ChipToggle
                rotulo={busca.rotulo}
                icone={<IconeLupa />}
                aberto={buscaExpandido}
                destacado={busca.ativo}
                onClick={() => setAbertoBusca(!buscaExpandido)}
              />
            )}
            {coluna && (
              <ChipToggle
                rotulo={coluna.rotulo}
                icone={<IconeLink />}
                aberto={coluna.visivel}
                destacado={coluna.visivel}
                onClick={coluna.onToggle}
              />
            )}
            {assinatura && (
              <ChipToggle
                rotulo={assinatura.rotulo}
                icone={<IconeCaneta />}
                aberto={assinatura.visivel}
                destacado={assinatura.visivel}
                onClick={assinatura.onToggle}
              />
            )}
            {/* Separa os chips de exibição (colunas/busca) do chip de filtros,
                que age sobre o conteúdo da tabela. */}
            {(busca || coluna || assinatura) && (
              <div
                aria-hidden="true"
                className="mx-1 h-5 w-px flex-none bg-ufsj-gray/25"
              />
            )}
            {buscaTitulo}
            <ChipToggle
              rotulo="Filtros"
              icone={<IconeFunil />}
              aberto={filtrosExpandido}
              destacado={ativo}
              onClick={() => {
                if (filtrosExpandido) aoFecharFiltros?.();
                setAbertoFiltros(!filtrosExpandido);
              }}
            />
            {menu}
          </div>
        </th>
      </tr>
      {busca && (
        <PainelExpansivel colSpan={colSpan} expandido={buscaExpandido}>
          {busca.children}
        </PainelExpansivel>
      )}
      {coluna?.children && (
        <PainelExpansivel colSpan={colSpan} expandido={coluna.visivel}>
          {coluna.children}
        </PainelExpansivel>
      )}
      {assinatura?.children && (
        <PainelExpansivel colSpan={colSpan} expandido={assinatura.visivel}>
          {assinatura.children}
        </PainelExpansivel>
      )}
      <PainelExpansivel colSpan={colSpan} expandido={filtrosExpandido}>
        {children}
      </PainelExpansivel>
    </>
  );
}
