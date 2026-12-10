import type { ButtonHTMLAttributes } from "react";

/**
 * Estilo padrão dos botões do FAC.
 *
 * Todo botão é só contorno: borda fina e fundo transparente (herda a
 * superfície onde está, então funciona nos dois temas). A cor mora na borda e
 * no texto.
 *
 * **Botões críticos** — os que confirmam uma ação de peso — seguem essa mesma
 * regra: fundo neutro, cor só no contorno e no rótulo. Quem dá o significado
 * é a cor, uma por tipo de resposta:
 *
 * - `neutro`   — o recuo ("Cancelar", "Voltar") e o botão comum: cinza;
 * - `critico`  — a confirmação destrutiva ou irreversível ("Excluir",
 *                "Apagar", "Confirmar envio", ativar o modo edição): vermelho;
 * - `atencao`  — a resposta que faz o trabalho voltar atrás sem destruir nada
 *                ("Devolver para revisão"): laranja;
 * - `confirmar`— a confirmação que faz avançar ("Marcar como válido",
 *                "Confirmar importação"): verde.
 *
 * O fundo colorido é exceção, reservado a estado — não a confirmação — para
 * que um botão crítico nunca se confunda com um controle ligado:
 *
 * - `ativo`         — toggle ligado (vermelho UFSJ);
 * - `atencao-ativo` — toggle ligado de um botão `atencao` (laranja);
 * - `sucesso`       — feedback temporário de operação concluída (verde);
 * - `claro`         — botão sobre fundo vermelho (topbar), contorno branco.
 *
 * Botões apenas-ícone redondos (kebab, fechar modal) não usam este padrão —
 * são controles discretos, sem borda.
 */
export type TomBotao =
  | "neutro"
  | "critico"
  | "atencao"
  | "confirmar"
  | "confirmar-hover"
  | "atencao-hover"
  | "info-hover"
  | "alerta-hover"
  | "critico-hover"
  | "modo-editar"
  | "modo-revisar"
  | "modo-apagar"
  | "ativo"
  | "atencao-ativo"
  | "sucesso"
  | "claro";

/** `icone` é o quadrado só-ícone (mesma borda, sem rótulo). */
export type TamanhoBotao = "icone" | "xs" | "sm" | "md" | "lg";

const BASE =
  "inline-flex items-center justify-center gap-1.5 rounded border font-medium normal-case tracking-normal transition-colors disabled:cursor-not-allowed disabled:opacity-50";

const TAMANHOS: Record<TamanhoBotao, string> = {
  icone: "h-8 w-8 text-sm max-sm:h-10 max-sm:w-10",
  xs: "px-3 py-1 text-xs max-sm:min-h-9",
  sm: "px-3 py-1.5 text-sm max-sm:min-h-10",
  md: "px-4 py-2 text-sm",
  lg: "px-5 py-2.5 text-base",
};

const TONS: Record<TomBotao, string> = {
  neutro:
    "border-ufsj-gray/40 dark:border-ufsj-gray/60 text-ufsj-gray hover:border-ufsj-red hover:text-accent",
  critico:
    "border-ufsj-red dark:border-accent text-accent hover:border-accent hover:bg-ufsj-red/10",
  // Laranja e verde seguem a mesma receita: escuros o bastante para contrastar
  // no claro, clareando no escuro, como o --color-accent faz com o vermelho.
  atencao:
    "border-orange-600 text-orange-700 hover:bg-orange-600/10 dark:border-orange-500 dark:text-orange-400 dark:hover:bg-orange-500/10",
  confirmar:
    "border-green-700 text-green-700 hover:bg-green-700/10 dark:border-green-500 dark:text-green-400 dark:hover:bg-green-500/10",
  // Neutros em repouso; a cor (verde/vermelho) só aparece ao passar o mouse.
  "confirmar-hover":
    "border-ufsj-gray/40 dark:border-ufsj-gray/60 text-ufsj-gray enabled:hover:border-green-700 enabled:hover:bg-green-700/10 enabled:hover:text-green-700 dark:enabled:hover:border-green-500 dark:enabled:hover:bg-green-500/10 dark:enabled:hover:text-green-400",
  "atencao-hover":
    "border-ufsj-gray/40 dark:border-ufsj-gray/60 text-ufsj-gray not-disabled:hover:border-orange-600 not-disabled:hover:bg-orange-600/10 not-disabled:hover:text-orange-700 dark:not-disabled:hover:border-orange-500 dark:not-disabled:hover:bg-orange-500/10 dark:not-disabled:hover:text-orange-400",
  "info-hover":
    "border-ufsj-gray/40 dark:border-ufsj-gray/60 text-ufsj-gray not-disabled:hover:border-blue-700 not-disabled:hover:bg-blue-700/10 not-disabled:hover:text-blue-700 dark:not-disabled:hover:border-blue-500 dark:not-disabled:hover:bg-blue-500/10 dark:not-disabled:hover:text-blue-400",
  "alerta-hover":
    "border-ufsj-gray/40 dark:border-ufsj-gray/60 text-ufsj-gray not-disabled:hover:border-yellow-500 not-disabled:hover:bg-yellow-500/10 not-disabled:hover:text-yellow-800 dark:not-disabled:hover:text-yellow-300",
  "critico-hover":
    "border-ufsj-gray/40 dark:border-ufsj-gray/60 text-ufsj-gray enabled:hover:border-ufsj-red enabled:hover:bg-ufsj-red/10 enabled:hover:text-accent",
  // Toggles que pintam as linhas da lista: no hover e quando pressionados
  // (aria-pressed), o botão leva a mesma cor do destaque que causa nas linhas.
  "modo-editar":
    "border-ufsj-gray/40 dark:border-ufsj-gray/60 text-ufsj-gray hover:border-yellow-500 hover:text-yellow-800 aria-pressed:border-yellow-500 aria-pressed:text-yellow-800 dark:hover:text-yellow-300 dark:aria-pressed:text-yellow-300",
  "modo-revisar":
    "border-ufsj-gray/40 dark:border-ufsj-gray/60 text-ufsj-gray hover:border-blue-500 hover:text-blue-700 aria-pressed:border-blue-500 aria-pressed:text-blue-700 dark:hover:text-blue-400 dark:aria-pressed:text-blue-400",
  "modo-apagar":
    "border-ufsj-gray/40 dark:border-ufsj-gray/60 text-ufsj-gray hover:border-ufsj-red hover:text-accent aria-pressed:border-ufsj-red aria-pressed:text-accent",
  ativo: "border-ufsj-red bg-ufsj-red text-ufsj-white hover:opacity-90",
  "atencao-ativo":
    "border-orange-600 bg-orange-600 text-ufsj-white hover:opacity-90",
  sucesso: "border-green-700 bg-green-700 text-ufsj-white hover:opacity-90",
  claro: "border-ufsj-white/50 text-ufsj-white hover:bg-ufsj-white/15",
};

/**
 * Classes do botão padrão, para quando o elemento não é um `<button>`
 * (`<a>`, `<Link>`, `<label>`) ou precisa de extras.
 */
export function classesBotao({
  tom = "neutro",
  tamanho = "sm",
  className = "",
}: {
  tom?: TomBotao;
  tamanho?: TamanhoBotao;
  className?: string;
} = {}): string {
  return `${BASE} ${TAMANHOS[tamanho]} ${TONS[tom]}${className ? ` ${className}` : ""}`;
}

/** Botão no estilo padrão do FAC. */
export function Botao({
  tom,
  tamanho,
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  tom?: TomBotao;
  tamanho?: TamanhoBotao;
}) {
  return (
    <button
      type={type}
      className={classesBotao({ tom, tamanho, className })}
      {...props}
    />
  );
}
