/**
 * Botão-ícone "X" que fecha uma subbar/painel expansível (ex.: "Fechar link",
 * "Fechar modo edição"). Cinza em repouso, vermelho ao passar o mouse. O texto
 * fica só em `aria-label`/`title`.
 */
export function BotaoFechar({
  rotulo,
  onClick,
  className = "",
}: {
  /** Descrição do que será fechado (ex.: "Fechar cadastro"). */
  rotulo: string;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={rotulo}
      title={rotulo}
      onClick={onClick}
      className={`grid size-10 shrink-0 sm:size-7 place-items-center rounded text-ufsj-gray transition-colors hover:text-accent ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        className="size-5"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        aria-hidden
      >
        <path d="M6 6l12 12M18 6 6 18" />
      </svg>
    </button>
  );
}
