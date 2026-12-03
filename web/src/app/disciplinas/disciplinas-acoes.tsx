"use client";

import Link from "next/link";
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
import { BarraModoEdicao, Colapsavel } from "@/components/barra-modo-edicao";
import { classesBotao } from "@/components/botao";
import { BotaoFechar } from "@/components/botao-fechar";

type Modo = "editar" | "revisar" | "apagar" | null;

const ModoContext = createContext<{
  modo: Modo;
  setModo: (modo: Modo) => void;
} | null>(null);

/** Compartilha o botão ativo da barra (Editar/Apagar) com a lista de disciplinas. */
export function ModoDisciplinasProvider({ children }: { children: ReactNode }) {
  const [modo, setModo] = useState<Modo>(null);
  const { enabled } = useEditMode();
  // Ao sair do modo edição (por qualquer caminho), Editar/Apagar terminam.
  useEffect(() => {
    if (!enabled) setModo(null);
  }, [enabled]);
  return (
    <ModoContext.Provider value={{ modo, setModo }}>
      {children}
    </ModoContext.Provider>
  );
}

/** Modo ativo na barra; só vale com o modo edição ligado. */
export function useModoDisciplinas(): Modo {
  const ctx = useContext(ModoContext);
  const { enabled } = useEditMode();
  return enabled ? (ctx?.modo ?? null) : null;
}

/**
 * Switch "Modo edição" na topbar. No modo edição, a lista também exibe os
 * chips de conferência (revisada/conferir) e os editores inline; os botões de
 * escrita ficam na barra (ver `BarraEdicaoDisciplinas`).
 */
export function DisciplinasAcoes({ podeEditar }: { podeEditar: boolean }) {
  useResetEditModeOnMount();

  // Coordenação do curso selecionado vê o switch; os demais nem sabem que ele existe.
  if (!podeEditar) return null;

  return <EditModeToggle />;
}

/** Barra do modo edição, sob a topbar: Nova disciplina, Editar e Apagar. */
export function BarraEdicaoDisciplinas({
  ppcAtivoAno,
  cursoSigla,
  podeEditar,
  podeApagar,
}: {
  ppcAtivoAno?: number;
  /** Sigla do curso selecionado, propagada ao cadastro de nova disciplina. */
  cursoSigla?: string;
  podeEditar: boolean;
  /** Só coordenação do curso e admin veem/usam "Apagar". */
  podeApagar: boolean;
}) {
  const ctx = useContext(ModoContext);
  if (!ctx) throw new Error("BarraEdicaoDisciplinas fora de ModoDisciplinasProvider");
  const { modo, setModo } = ctx;

  const params = new URLSearchParams();
  if (cursoSigla) params.set("curso", cursoSigla);
  if (ppcAtivoAno !== undefined) params.set("ppc", String(ppcAtivoAno));
  const qs = params.toString();

  // Editar, Revisar e Apagar são exclusivos: ambos usam o clique nas linhas.
  const alternar = (alvo: Exclude<Modo, null>) =>
    setModo(modo === alvo ? null : alvo);

  return (
    <BarraModoEdicao
      podeEditar={podeEditar}
      acoesDireita={
        podeApagar ? (
          <button
            type="button"
            onClick={() => alternar("apagar")}
            aria-pressed={modo === "apagar"}
            className={classesBotao({
              tom: "modo-apagar",
              tamanho: "md",
            })}
          >
            Apagar
          </button>
        ) : undefined
      }
      paineis={
        <>
          <Colapsavel aberto={modo === "editar"}>
            <PainelModo
              titulo="Editar disciplina"
              onFechar={() => setModo(null)}
              rotuloFechar="Fechar edição"
            >
              Clique na disciplina que deseja editar
            </PainelModo>
          </Colapsavel>
          <Colapsavel aberto={modo === "revisar"}>
            <PainelModo
              titulo="Revisar ementa de disciplina"
              onFechar={() => setModo(null)}
              rotuloFechar="Fechar revisão"
            >
              Selecione uma disciplina para revisar seus campos em relação ao
              PPC do curso
            </PainelModo>
          </Colapsavel>
          <Colapsavel aberto={modo === "apagar" && podeApagar}>
            <PainelModo
              titulo="Apagar registro"
              onFechar={() => setModo(null)}
              rotuloFechar="Fechar exclusão"
            >
              Selecione a linha de registro que deseja remover e então confirme
            </PainelModo>
          </Colapsavel>
        </>
      }
    >
      <Link
        href={qs ? `/disciplinas/nova?${qs}` : "/disciplinas/nova"}
        className={classesBotao({ tom: "neutro", tamanho: "md" })}
      >
        Cadastro
      </Link>
      <button
        type="button"
        onClick={() => alternar("editar")}
        aria-pressed={modo === "editar"}
        className={classesBotao({
          tom: "modo-editar",
          tamanho: "md",
        })}
      >
        Editar
      </button>
      <button
        type="button"
        onClick={() => alternar("revisar")}
        aria-pressed={modo === "revisar"}
        className={classesBotao({
          tom: "modo-revisar",
          tamanho: "md",
        })}
      >
        Revisar com o PPC
      </button>
    </BarraModoEdicao>
  );
}

/** Barra do modo edição na página de detalhes de uma disciplina: só "Editar". */
export function BarraEdicaoDetalhe({
  editarHref,
  podeEditar,
}: {
  editarHref: string;
  podeEditar: boolean;
}) {
  return (
    <BarraModoEdicao podeEditar={podeEditar}>
      <Link
        href={editarHref}
        className={classesBotao({ tom: "modo-editar", tamanho: "md" })}
      >
        Editar
      </Link>
    </BarraModoEdicao>
  );
}

function PainelModo({
  titulo,
  rotuloFechar,
  onFechar,
  children,
}: {
  titulo: string;
  rotuloFechar: string;
  onFechar: () => void;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-6xl px-6">
      <hr className="border-ufsj-gray/30" />
      <div className="flex items-center gap-3 pt-4 pb-1">
        <h2 className="text-base font-semibold text-ink">{titulo}</h2>
        <div className="ml-auto">
          <BotaoFechar rotulo={rotuloFechar} onClick={onFechar} />
        </div>
      </div>
      <p className="pb-4 text-sm text-ufsj-gray">{children}</p>
    </div>
  );
}
