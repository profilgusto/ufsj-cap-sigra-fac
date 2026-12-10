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
import { CabecalhoPainel } from "@/components/dica-ajuda";
import { BarraModoEdicao, Colapsavel } from "@/components/barra-modo-edicao";

const OfertasContext = createContext<{
  /** Coluna "Professores" editável (botão "Atribuir Professor" da barra). */
  atribuindo: boolean;
  setAtribuindo: (atribuindo: boolean) => void;
  /** Coluna "Ofertada em" editável (botão "Alterar Oferta" da barra). */
  alterando: boolean;
  setAlterando: (alterando: boolean) => void;
  /** Clicar numa disciplina cria uma nova oferta (botão "Nova turma de disciplina"). */
  criando: boolean;
  setCriando: (criando: boolean) => void;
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

/** Alteração de ofertas ligada? Só vale com o modo edição ativo. */
export function useAlterarOferta() {
  const { alterando } = useOfertasModo();
  const { enabled } = useEditMode();
  return alterando && enabled;
}

/** Criação de ofertas ligada? Só vale com o modo edição ativo. */
export function useNovaOferta() {
  const { criando } = useOfertasModo();
  const { enabled } = useEditMode();
  return criando && enabled;
}

/**
 * Compartilha o estado dos modos "Atribuir Professor", "Alterar Oferta" e
 * "Nova turma de disciplina" entre a barra e a tabela. Os modos são exclusivos: ligar um
 * desliga os outros.
 */
export function ModoOfertasProvider({ children }: { children: ReactNode }) {
  const [atribuindo, setAtribuindoRaw] = useState(false);
  const [alterando, setAlterandoRaw] = useState(false);
  const [criando, setCriandoRaw] = useState(false);
  const setAtribuindo = (v: boolean) => {
    setAtribuindoRaw(v);
    if (v) {
      setAlterandoRaw(false);
      setCriandoRaw(false);
    }
  };
  const setAlterando = (v: boolean) => {
    setAlterandoRaw(v);
    if (v) {
      setAtribuindoRaw(false);
      setCriandoRaw(false);
    }
  };
  const setCriando = (v: boolean) => {
    setCriandoRaw(v);
    if (v) {
      setAtribuindoRaw(false);
      setAlterandoRaw(false);
    }
  };
  useResetEditModeOnMount();
  return (
    <OfertasContext.Provider
      value={{
        atribuindo,
        setAtribuindo,
        alterando,
        setAlterando,
        criando,
        setCriando,
      }}
    >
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
 * botão "Atribuir Professor", cujo painel explica o que o modo libera na tabela.
 */
export function BarraEdicaoOfertas({
  podeEditar,
  semestre,
}: {
  podeEditar: boolean;
  /** Semestre exibido, no formato "2027/1". */
  semestre: string;
}) {
  const {
    atribuindo,
    setAtribuindo,
    alterando,
    setAlterando,
    criando,
    setCriando,
  } = useOfertasModo();
  const { enabled } = useEditMode();

  // Ao sair do modo edição (por qualquer caminho), os modos também terminam.
  useEffect(() => {
    if (!enabled) {
      setAtribuindo(false);
      setAlterando(false);
      setCriando(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  return (
    <BarraModoEdicao
      podeEditar={podeEditar}
      paineis={
        <>
        <Colapsavel aberto={criando}>
          <div className="mx-auto max-w-6xl px-6">
            <hr className="border-ufsj-gray/30" />
            <CabecalhoPainel
              titulo={
                <>
                  Nova turma de disciplina no semestre{" "}
                  <strong className="text-lg font-bold">{semestre}</strong>
                </>
              }
              ajuda="Cada turma tem docentes, link e plano de ensino próprios; quando há mais de uma, o nome da disciplina ganha o sufixo “- Turma A”, “- Turma B”… Para desfazer uma turma, use “Alterar Oferta” (só se o plano ainda não foi iniciado)."
              direita={<BotaoFechar rotulo="Fechar nova turma de oferta" onClick={() => setCriando(false)} />}
            />
            <p className="pb-2 text-sm text-ufsj-gray">
              Clique em uma disciplina da tabela: será criada a oferta de uma
              nova turma daquela disciplina no semestre. Para deletar uma
              turma ofertada, basta acessar a ferramenta “Alterar Oferta” e
              marcá-la como “não ofertada”.
            </p>
          </div>
        </Colapsavel>
        <Colapsavel aberto={alterando}>
          <div className="mx-auto max-w-6xl px-6">
            <hr className="border-ufsj-gray/30" />
            <CabecalhoPainel
              titulo={
                <>
                  Alterar a oferta das disciplinas no semestre{" "}
                  <strong className="text-lg font-bold">{semestre}</strong>
                </>
              }
              ajuda="Na coluna “Ofertada em”, clique no chip da disciplina e escolha “ofertada” ou “não ofertada”. Atribuir um professor a uma disciplina não ofertada também a torna ofertada. Não é possível desfazer a oferta de uma disciplina cujo plano de ensino já foi iniciado."
              direita={<BotaoFechar rotulo="Fechar alteração de oferta" onClick={() => setAlterando(false)} />}
            />
          </div>
        </Colapsavel>
        <Colapsavel aberto={atribuindo}>
          <div className="mx-auto max-w-6xl px-6">
            <hr className="border-ufsj-gray/30" />
            <CabecalhoPainel
              titulo={
                <>
                  Atribuir professor(a) às disciplinas do semestre{" "}
                  <strong className="text-lg font-bold">{semestre}</strong>
                </>
              }
              ajuda="Na coluna “Professores”, escolha um(a) docente na lista de cada disciplina e clique em “+” para atribuí-lo(a) à oferta do semestre. Atribuir um(a) docente a uma disciplina “não ofertada” a torna automaticamente “ofertada” no semestre. Para remover uma atribuição, clique no nome do(a) docente (a disciplina continua ofertada)."
              direita={<BotaoFechar rotulo="Fechar atribuição" onClick={() => setAtribuindo(false)} />}
            />
          </div>
        </Colapsavel>
        </>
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
        Atribuir Professor
      </button>
      <button
        type="button"
        onClick={() => setAlterando(!alterando)}
        aria-pressed={alterando}
        className={classesBotao({
          tom: alterando ? "critico" : "neutro",
          tamanho: "md",
        })}
      >
        Alterar Oferta
      </button>
      <button
        type="button"
        onClick={() => setCriando(!criando)}
        aria-pressed={criando}
        className={classesBotao({
          tom: criando ? "critico" : "neutro",
          tamanho: "md",
        })}
      >
        Nova turma de disciplina
      </button>
    </BarraModoEdicao>
  );
}
