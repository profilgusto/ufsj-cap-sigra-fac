"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  EditIcon,
  EditModeToggle,
  useEditMode,
  useResetEditModeOnMount,
} from "@/components/edit-mode";
import { ProfessorForm, formularioSujo } from "./professor-form";
import { Botao, classesBotao } from "@/components/botao";
import { BotaoFechar } from "@/components/botao-fechar";
import { Colapsavel } from "@/components/barra-modo-edicao";
import { useChamarAtencao } from "@/components/guarda-alteracoes";

const CadastroContext = createContext<{
  aberto: boolean;
  alternar: (aberto: boolean) => void;
  /** Registros da tabela editáveis (botão "Editar" da barra). */
  editando: boolean;
  setEditando: (editando: boolean) => void;
  /** Linhas da tabela clicáveis para apagar (botão "Apagar" da barra). */
  apagando: boolean;
  setApagando: (apagando: boolean) => void;
  /** Campos da tabela com alterações não salvas (ver `useMarcarSujo`). */
  marcarSujo: (id: string, sujo: boolean) => void;
  temEdicaoSuja: () => boolean;
  /** Muda a cada alteração no conjunto de campos sujos. */
  versaoEdicao: number;
} | null>(null);

/** Permite a um campo da tabela informar se tem alterações não salvas. */
export function useMarcarSujo() {
  return useCadastro().marcarSujo;
}

/** Edição dos registros ligada? Só vale com o modo edição ativo. */
export function useEdicaoRegistros() {
  const { editando } = useCadastro();
  const { enabled } = useEditMode();
  return editando && enabled;
}

/** Exclusão de registros ligada? Só vale com o modo edição ativo. */
export function useApagarRegistros() {
  const { apagando } = useCadastro();
  const { enabled } = useEditMode();
  return apagando && enabled;
}

function useCadastro() {
  const ctx = useContext(CadastroContext);
  if (!ctx) throw new Error("useCadastro fora de CadastroProvider");
  return ctx;
}

/** Mantém o estado de visibilidade da barra de cadastro compartilhado entre
 * o botão da topbar e o formulário, exibido logo abaixo dela. */
export function CadastroProfessorProvider({ children }: { children: ReactNode }) {
  const [aberto, setAberto] = useState(false);
  const [editando, setEditando] = useState(false);
  const [apagando, setApagando] = useState(false);
  const sujos = useRef(new Set<string>());
  const [versaoEdicao, setVersaoEdicao] = useState(0);
  const marcarSujo = useCallback((id: string, sujo: boolean) => {
    if (sujo === sujos.current.has(id)) return;
    if (sujo) sujos.current.add(id);
    else sujos.current.delete(id);
    setVersaoEdicao((v) => v + 1);
  }, []);
  useResetEditModeOnMount();
  return (
    <CadastroContext.Provider
      value={{
        aberto,
        alternar: setAberto,
        editando,
        setEditando,
        apagando,
        setApagando,
        marcarSujo,
        temEdicaoSuja: () => sujos.current.size > 0,
        versaoEdicao,
      }}
    >
      {children}
    </CadastroContext.Provider>
  );
}

/** Switch de modo edição, na topbar. */
export function AcoesProfessores({ podeEditar }: { podeEditar: boolean }) {
  if (!podeEditar) return null;
  return <EditModeToggle />;
}

/**
 * Barra do modo edição: expande logo abaixo da topbar quando o modo edição
 * está ativo e abriga os botões de edição e o formulário de cadastro.
 */
export function BarraEdicaoProfessores({
  podeEditar,
  podeApagar,
  departamentos,
}: {
  podeEditar: boolean;
  /** Remoção é global: restrita a admin/SIGRA. */
  podeApagar: boolean;
  departamentos: string[];
}) {
  const {
    aberto,
    alternar,
    editando,
    setEditando,
    apagando,
    setApagando,
    temEdicaoSuja,
    versaoEdicao,
  } = useCadastro();
  const { enabled } = useEditMode();
  const visivel = podeEditar && enabled;

  // Ao sair do modo edição (por qualquer caminho), a edição dos registros
  // também termina.
  useEffect(() => {
    if (!enabled) {
      setEditando(false);
      setApagando(false);
    }
  }, [enabled, setEditando, setApagando]);
  const formRef = useRef<HTMLFormElement>(null);
  // O que está sendo fechado quando há modificações não salvas a descartar.
  // `alvo`: o que se quer fechar; `onde`: em qual subdiv a pergunta aparece
  // (a que tem as modificações não salvas).
  const [confirmando, setConfirmando] = useState<{
    alvo: Alvo;
    onde: "cadastro" | "edicao";
  } | null>(null);
  const [chave, setChave] = useState(0);
  const { toggle } = useEditMode();
  // Com o aviso de descarte visível, os botões de salvar chamam atenção.
  useChamarAtencao(confirmando !== null);

  // Qualquer nova modificação nos campos dispensa a pergunta pendente.
  useEffect(() => {
    setConfirmando(null);
  }, [versaoEdicao]);

  function abrir() {
    setChave((c) => c + 1);
    alternar(true);
  }

  const fechar = useCallback(() => {
    setConfirmando(null);
    alternar(false);
  }, [alternar]);

  function fecharModoEdicao() {
    fechar();
    setEditando(false);
    setApagando(false);
    toggle();
  }

  /** Executa o fechamento pedido, sem perguntar. */
  function executar(alvo: Alvo) {
    setConfirmando(null);
    if (alvo === "cadastro") fechar();
    else if (alvo === "edicao") setEditando(false);
    else if (alvo === "apagar") {
      // Editar e Apagar são exclusivos: ambos usam o clique nas linhas.
      setEditando(false);
      setApagando(true);
    } else fecharModoEdicao();
  }

  /** Fecha direto se não há nada não salvo; senão pergunta antes de descartar. */
  function pedirFechamento(alvo: Alvo) {
    const cadastroSujo = aberto && formularioSujo(formRef.current);
    const edicaoSuja = editando && temEdicaoSuja();
    const pergunta =
      alvo === "cadastro"
        ? cadastroSujo && "cadastro"
        : alvo === "edicao" || alvo === "apagar"
          ? edicaoSuja && "edicao"
          : cadastroSujo
            ? "cadastro"
            : edicaoSuja && "edicao";
    if (pergunta) setConfirmando({ alvo, onde: pergunta });
    else executar(alvo);
  }

  function descartar() {
    if (confirmando) executar(confirmando.alvo);
  }

  return (
    <Colapsavel aberto={visivel}>
        <div className="border-b border-ufsj-gray/30 bg-card">
          <div className="relative mx-auto flex max-w-6xl flex-wrap items-center gap-3 py-3 pl-6 pr-14">
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
              <EditIcon className="h-4 w-4" />
              Modo edição
            </span>
            <button
              type="button"
              onClick={aberto ? () => pedirFechamento("cadastro") : abrir}
              aria-expanded={aberto}
              className={classesBotao({
                tom: aberto ? "critico" : "neutro",
                tamanho: "md",
              })}
            >
              Cadastro
            </button>
            <button
              type="button"
              onClick={() => {
                if (editando) pedirFechamento("edicao");
                else {
                  setApagando(false);
                  setEditando(true);
                }
              }}
              aria-pressed={editando}
              className={classesBotao({
                tom: editando ? "critico" : "neutro",
                tamanho: "md",
              })}
            >
              Editar
            </button>
            {podeApagar && (
              <button
                type="button"
                onClick={() =>
                  apagando ? setApagando(false) : pedirFechamento("apagar")
                }
                aria-pressed={apagando}
                className={classesBotao({
                  tom: apagando ? "critico" : "neutro",
                  tamanho: "md",
                })}
              >
                Apagar
              </button>
            )}
            <BotaoFechar
              rotulo="Fechar modo edição"
              className="absolute right-6 top-3"
              onClick={() => pedirFechamento("modo")}
            />
          </div>
          {/* Conteúdo da funcionalidade, separado por uma régua e animado. O
              formulário continua montado durante a retração (para a animação
              não mostrar o vazio) e é remontado, zerado, a cada abertura. */}
          <Colapsavel aberto={aberto}>
              <div className="mx-auto max-w-6xl px-6">
                <hr className="border-ufsj-gray/30" />
                <div className="flex items-center gap-3 pt-4 pb-3">
                  <h2 className="text-base font-semibold text-ink">
                    Cadastro de professor(a)
                  </h2>
                  <div className="ml-auto flex items-center gap-3">
                    {confirmando?.onde === "cadastro" && (
                      <PerguntaDescartar onDescartar={descartar} />
                    )}
                    <BotaoFechar rotulo="Fechar cadastro" onClick={() => pedirFechamento("cadastro")} />
                  </div>
                </div>
                {/* Voltar a editar dispensa a pergunta de descarte. */}
                <div className="pb-4" onInput={() => setConfirmando(null)}>
                  {chave > 0 && (
                    <ProfessorForm
                      key={chave}
                      departamentos={departamentos}
                      formRef={formRef}
                      onSalvo={fechar}
                    />
                  )}
                </div>
              </div>
          </Colapsavel>
          {/* Edição dos registros: os campos da tabela viram editáveis ao clicar. */}
          <Colapsavel aberto={editando}>
            <div className="mx-auto max-w-6xl px-6">
              <hr className="border-ufsj-gray/30" />
              <div className="flex items-center gap-3 pt-4 pb-1">
                <h2 className="text-base font-semibold text-ink">
                  Editar registro de professor(a)
                </h2>
                <div className="ml-auto flex items-center gap-3">
                  {confirmando?.onde === "edicao" && (
                    <PerguntaDescartar onDescartar={descartar} />
                  )}
                  <BotaoFechar rotulo="Fechar edição" onClick={() => pedirFechamento("edicao")} />
                </div>
              </div>
              <p className="pb-4 text-sm text-ufsj-gray">
                Clique no campo que deseja editar
              </p>
            </div>
          </Colapsavel>
          {/* Exclusão: a linha clicada pede confirmação num modal. */}
          <Colapsavel aberto={apagando}>
            <div className="mx-auto max-w-6xl px-6">
              <hr className="border-ufsj-gray/30" />
              <div className="flex items-center gap-3 pt-4 pb-1">
                <h2 className="text-base font-semibold text-ink">
                  Apagar registro
                </h2>
                <div className="ml-auto">
                  <BotaoFechar rotulo="Fechar exclusão" onClick={() => setApagando(false)} />
                </div>
              </div>
              <p className="pb-4 text-sm text-ufsj-gray">
                Selecione a linha de registro que deseja remover e então
                confirme
              </p>
            </div>
          </Colapsavel>
        </div>
    </Colapsavel>
  );
}

type Alvo = "cadastro" | "edicao" | "apagar" | "modo";

/** "Descartar as modificações não salvas?" + botão, seguido de uma régua vertical. */
function PerguntaDescartar({ onDescartar }: { onDescartar: () => void }) {
  return (
    <>
      <div
        role="alertdialog"
        aria-label="Descartar modificações"
        className="flex flex-wrap items-center gap-2 text-sm text-ink"
      >
        <span>Descartar as modificações não salvas?</span>
        <Botao tom="critico" tamanho="xs" onClick={onDescartar}>
          Descartar
        </Botao>
      </div>
      <span aria-hidden className="h-5 w-px bg-ufsj-gray/40" />
    </>
  );
}
