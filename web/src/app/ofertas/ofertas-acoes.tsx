"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  EditModeToggle,
  useEditMode,
  useResetEditModeOnMount,
} from "@/components/edit-mode";
import { classesBotao } from "@/components/botao";
import { BotaoFechar } from "@/components/botao-fechar";
import { BarraModoEdicao, Colapsavel } from "@/components/barra-modo-edicao";

const OfertasContext = createContext<{
  /** Coluna "Professores" editável (botão "Atribuir" da barra). */
  atribuindo: boolean;
  setAtribuindo: (atribuindo: boolean) => void;
} | null>(null);

function useOfertasModo() {
  const ctx = useContext(OfertasContext);
  if (!ctx) throw new Error("useOfertasModo fora de ModoOfertasProvider");
  return ctx;
}

/** Atribuição de professores ligada? Só vale com o modo edição ativo. */
export function useAtribuirProfessores() {
  const { atribuindo } = useOfertasModo();
  const { enabled } = useEditMode();
  return atribuindo && enabled;
}

/** Compartilha o estado do modo "Atribuir" entre a barra e a tabela. */
export function ModoOfertasProvider({ children }: { children: ReactNode }) {
  const [atribuindo, setAtribuindo] = useState(false);
  useResetEditModeOnMount();
  return (
    <OfertasContext.Provider value={{ atribuindo, setAtribuindo }}>
      {children}
    </OfertasContext.Provider>
  );
}

/** Switch de modo edição, na topbar. */
export function AcoesOfertas({ podeEditar }: { podeEditar: boolean }) {
  if (!podeEditar) return null;
  return <EditModeToggle />;
}

/**
 * Barra do modo edição de /ofertas: expande logo abaixo da topbar e abriga o
 * botão "Atribuir", cujo painel explica o que o modo libera na tabela.
 */
export function BarraEdicaoOfertas({
  podeEditar,
  semestre,
}: {
  podeEditar: boolean;
  /** Semestre exibido, no formato "2027/1". */
  semestre: string;
}) {
  const { atribuindo, setAtribuindo } = useOfertasModo();
  const { enabled } = useEditMode();

  // Ao sair do modo edição (por qualquer caminho), a atribuição também termina.
  useEffect(() => {
    if (!enabled) setAtribuindo(false);
  }, [enabled, setAtribuindo]);

  return (
    <BarraModoEdicao
      podeEditar={podeEditar}
      paineis={
        <Colapsavel aberto={atribuindo}>
          <div className="mx-auto max-w-6xl px-6">
            <hr className="border-ufsj-gray/30" />
            <div className="flex items-center gap-3 pt-4 pb-1">
              <h2 className="text-base font-semibold text-ink">
                Atribuir professor(a) às disciplinas do semestre{" "}
                <strong className="text-lg font-bold">{semestre}</strong>
              </h2>
              <div className="ml-auto">
                <BotaoFechar rotulo="Fechar atribuição" onClick={() => setAtribuindo(false)} />
              </div>
            </div>
            <p className="pb-4 text-sm text-ufsj-gray">
              Na coluna “Professores”, escolha um(a) docente na lista de cada
              disciplina e clique em “+” para atribuí-lo(a) à oferta do
              semestre. Para remover uma atribuição, clique no nome do(a)
              docente.
            </p>
          </div>
        </Colapsavel>
      }
    >
      <button
        type="button"
        onClick={() => setAtribuindo(!atribuindo)}
        aria-pressed={atribuindo}
        className={classesBotao({
          tom: atribuindo ? "critico" : "neutro",
          tamanho: "md",
        })}
      >
        Atribuir
      </button>
    </BarraModoEdicao>
  );
}
