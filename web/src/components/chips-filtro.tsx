/** Chips de seleção da área de filtros das tabelas (visual neutro, cinza). */

type PropsChip = {
  ativo: boolean;
  onClick: () => void;
  children: React.ReactNode;
};

/** Chip de uma opção de filtro. */
export function Chip({ ativo, onClick, children }: PropsChip) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-2.5 py-0.5 text-[11px] transition-colors ${
        ativo
          ? "border-ufsj-gray bg-ufsj-gray font-bold text-surface"
          : "border-ufsj-gray/30 bg-transparent text-ink hover:bg-ufsj-gray/10"
      }`}
    >
      {children}
    </button>
  );
}

/** Chip coringa (Todos/Nenhum/atalhos): maior, para os atalhos da seleção. */
export function ChipCoringa({ ativo, onClick, children }: PropsChip) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-4 py-1.5 text-sm transition-colors ${
        ativo
          ? "border-ufsj-gray bg-ufsj-gray font-bold text-surface"
          : "border-ufsj-gray/30 bg-transparent text-ink hover:bg-ufsj-gray/10"
      }`}
    >
      {children}
    </button>
  );
}
