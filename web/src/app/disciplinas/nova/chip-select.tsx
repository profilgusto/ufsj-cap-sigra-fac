"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";

/** Minúsculas e sem acentos, para a busca "não se importar" com diacríticos. */
function semAcento(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/**
 * Opção do chip-select: um rótulo simples, ou um objeto com valor/rótulo
 * distintos e um `hint` opcional exibido esmaecido ao lado do rótulo na lista.
 */
export type ChipOption =
  | string
  | { value: string; label: string; hint?: string };

/**
 * Seleção por "chips": o usuário digita para filtrar e SÓ pode escolher itens
 * da lista (clicando ou com Enter). Cada escolha vira um chip removível; não é
 * possível gravar texto que não esteja nas opções.
 *
 * - `multiple`: permite vários chips (pré-requisito/correquisito). O valor
 *   enviado no form é a junção com `joinWith`.
 * - `emptyValue`: valor enviado quando nada é selecionado (ex.: "não há").
 * - As opções podem ser strings (rótulo = valor) ou pares `{value,label}`
 *   quando o que se envia difere do que se exibe (ex.: id vs. nome).
 *
 * O valor de submit vai num <input type="hidden" name={name}> como a junção dos
 * `value` selecionados.
 */
export function ChipSelect({
  name,
  options,
  multiple = false,
  defaultValues = [],
  placeholder,
  required = false,
  joinWith = " e ",
  emptyValue = "",
  className,
  max = 200,
  onChange,
  rotuloItem = "uma opção",
  onAviso,
  completarUnico = false,
  autoFocus = false,
}: {
  /** Foca o campo de texto ao montar. */
  autoFocus?: boolean;
  /**
   * Ao sair do campo, se o texto parcial corresponder a uma única opção, ela
   * vira chip (ex.: "det" → "DETEM" quando é a única que contém "det").
   */
  completarUnico?: boolean;
  /**
   * Se informado, o aviso de texto inválido é entregue a quem chama (para ser
   * exibido em outro lugar) em vez de aparecer abaixo do campo. `null` limpa.
   */
  onAviso?: (aviso: string | null) => void;
  /** Como o item é citado no aviso de texto inválido (ex.: "um departamento"). */
  rotuloItem?: string;
  name: string;
  options: ChipOption[];
  multiple?: boolean;
  /** Valores (não rótulos) inicialmente selecionados. */
  defaultValues?: string[];
  placeholder?: string;
  required?: boolean;
  joinWith?: string;
  emptyValue?: string;
  className?: string;
  max?: number;
  /** Notificado com os valores selecionados a cada inclusão/remoção. */
  onChange?: (values: string[]) => void;
}) {
  const opcoes = useMemo(
    () =>
      options.map((o) =>
        typeof o === "string" ? { value: o, label: o } : o,
      ),
    [options],
  );
  const labelDe = useMemo(() => {
    const m = new Map(opcoes.map((o) => [o.value, o.label]));
    return (value: string) => m.get(value) ?? value;
  }, [opcoes]);

  const [selected, setSelected] = useState<string[]>(defaultValues);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  /** Último texto digitado que não corresponde a nenhuma opção. */
  const [invalido, setInvalido] = useState<string | null>(null);
  const textoAviso = invalido
    ? `“${invalido}” não é ${rotuloItem} válido. Clique no campo vazio para ver a lista de opções válidas.`
    : null;
  const avisoRef = useRef(onAviso);
  avisoRef.current = onAviso;
  useEffect(() => {
    avisoRef.current?.(textoAviso);
  }, [textoAviso]);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const listId = useId();

  const q = semAcento(query);
  const filtered = opcoes
    .filter(
      (o) =>
        semAcento(`${o.label} ${o.hint ?? ""}`).includes(q) &&
        !selected.includes(o.value),
    )
    .slice(0, max);

  const submitValue = selected.length ? selected.join(joinWith) : emptyValue;

  /**
   * Ao sair do campo (Tab ou clique fora), se o texto digitado for exatamente
   * uma opção ainda não escolhida — sem diferenciar maiúsculas/minúsculas nem
   * acentos —, ela vira chip automaticamente. Texto sem correspondência exata
   * é mantido como está.
   */
  function confirmarDigitado() {
    const digitado = semAcento(query.trim());
    if (!digitado) return;
    const exata = opcoes.find(
      (o) =>
        !selected.includes(o.value) &&
        (semAcento(o.label) === digitado || semAcento(o.value) === digitado),
    );
    if (exata) {
      adicionar(exata.value, false);
      return;
    }
    // Texto parcial que só poderia ser uma opção (ex.: "det" → "DETEM").
    if (completarUnico) {
      const candidatas = opcoes.filter(
        (o) =>
          !selected.includes(o.value) &&
          semAcento(`${o.label} ${o.hint ?? ""}`).includes(digitado),
      );
      if (candidatas.length === 1) {
        adicionar(candidatas[0].value, false);
        return;
      }
    }
    // Sem correspondência: limpa o campo e avisa, sugerindo abrir a lista.
    setInvalido(query.trim());
    setQuery("");
  }

  function adicionar(value: string, manterFoco = true) {
    setInvalido(null);
    const next = multiple ? [...selected, value] : [value];
    setSelected(next);
    onChange?.(next);
    setQuery("");
    setActive(-1);
    if (multiple && manterFoco) {
      setOpen(true);
      inputRef.current?.focus();
    } else {
      setOpen(false);
    }
  }

  function remover(value: string) {
    const next = selected.filter((s) => s !== value);
    setSelected(next);
    onChange?.(next);
  }

  return (
    <div className="relative">
      <input type="hidden" name={name} value={submitValue} />
      <div
        className={`flex flex-wrap items-center gap-1 ${className ?? ""}`}
        onClick={() => inputRef.current?.focus()}
      >
        {selected.map((chip) => (
          <span
            key={chip}
            className="inline-flex items-center gap-1 rounded bg-ufsj-red/10 px-2 py-0.5 text-sm text-accent"
          >
            {labelDe(chip)}
            <button
              type="button"
              aria-label={`Remover ${labelDe(chip)}`}
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                remover(chip);
              }}
              className="leading-none text-accent/70 hover:text-accent"
            >
              ×
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          id={`${listId}-busca`}
          name={`${name}-busca`}
          aria-label={placeholder}
          value={query}
          // Só exige preenchimento quando é obrigatório e nada foi escolhido.
          required={required && selected.length === 0}
          placeholder={selected.length && !multiple ? "" : placeholder}
          autoComplete="off"
          role="combobox"
          aria-expanded={open && filtered.length > 0}
          aria-controls={listId}
          className="min-w-[8rem] flex-1 border-0 bg-transparent p-0.5 outline-none normal-case"
          onChange={(e) => {
            setQuery(e.target.value);
            setInvalido(null);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => {
            setOpen(true);
            setInvalido(null);
          }}
          onBlur={() => {
            confirmarDigitado();
            blurTimer.current = setTimeout(() => setOpen(false), 120);
          }}
          onKeyDown={(e) => {
            if (
              e.key === "Backspace" &&
              query === "" &&
              selected.length > 0
            ) {
              remover(selected[selected.length - 1]);
              return;
            }
            // Enter sem item destacado, com o texto igual a uma opção: vira
            // chip em vez de enviar o formulário com o campo vazio.
            if (e.key === "Enter" && active < 0 && query.trim() !== "") {
              const digitado = semAcento(query.trim());
              if (
                opcoes.some(
                  (o) =>
                    !selected.includes(o.value) &&
                    (semAcento(o.label) === digitado ||
                      semAcento(o.value) === digitado),
                )
              ) {
                e.preventDefault();
                confirmarDigitado();
                return;
              }
            }
            if (!open || filtered.length === 0) return;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((i) => (i + 1) % filtered.length);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((i) => (i <= 0 ? filtered.length - 1 : i - 1));
            } else if (e.key === "Enter" && active >= 0) {
              e.preventDefault();
              adicionar(filtered[active].value);
            } else if (e.key === "Escape") {
              setOpen(false);
            }
          }}
        />
      </div>
      {open && filtered.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-10 mt-1 max-h-56 w-full overflow-auto rounded border border-ufsj-gray/40 bg-card shadow-lg"
        >
          {filtered.map((opcao, i) => (
            <li key={opcao.value} role="option" aria-selected={i === active}>
              <button
                type="button"
                // Fora da ordem do Tab: senão, com a lista aberta, o Tab cai
                // na 1ª opção em vez de seguir para o próximo campo.
                tabIndex={-1}
                // onMouseDown roda antes do onBlur do input, garantindo a seleção
                onMouseDown={(e) => {
                  e.preventDefault();
                  if (blurTimer.current) clearTimeout(blurTimer.current);
                  adicionar(opcao.value);
                }}
                className={`block w-full px-3 py-1.5 text-left text-sm normal-case ${
                  i === active ? "bg-ufsj-red/10" : "hover:bg-ufsj-gray/10"
                }`}
              >
                {opcao.label}
                {opcao.hint && (
                  <span className="ml-2 text-ufsj-gray/60">{opcao.hint}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      {invalido && !onAviso && (
        <p role="alert" className="mt-1 text-sm text-accent">
          {textoAviso}
        </p>
      )}
    </div>
  );
}
