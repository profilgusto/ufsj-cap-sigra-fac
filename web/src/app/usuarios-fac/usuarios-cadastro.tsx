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
import { BarraModoEdicao, Colapsavel } from "@/components/barra-modo-edicao";
import { Botao, classesBotao } from "@/components/botao";
import { BotaoFechar } from "@/components/botao-fechar";
import {
  EditModeToggle,
  useEditMode,
  useResetEditModeOnMount,
} from "@/components/edit-mode";
import type { CursoOpcao } from "./linha-usuario";
import { UsuarioForm } from "./usuario-form";
import { useChamarAtencao } from "@/components/guarda-alteracoes";

const ModoContext = createContext<{
  /** Painel "Cadastro" aberto. */
  aberto: boolean;
  setAberto: (aberto: boolean) => void;
  /** Campos da tabela editáveis (botão "Editar" da barra). */
  editando: boolean;
  setEditando: (editando: boolean) => void;
  /** Linhas da tabela clicáveis para apagar (botão "Apagar" da barra). */
  apagando: boolean;
  setApagando: (apagando: boolean) => void;
  /** Linhas clicáveis para enviar link de senha (botão "Enviar link de senha"). */
  enviando: boolean;
  setEnviando: (enviando: boolean) => void;
  /** Campos da tabela com alterações não salvas (ver `useMarcarSujo`). */
  marcarSujo: (id: string, sujo: boolean) => void;
  temEdicaoSuja: () => boolean;
  /** Muda a cada alteração no conjunto de campos sujos. */
  versaoEdicao: number;
} | null>(null);

function useModo() {
  const ctx = useContext(ModoContext);
  if (!ctx) throw new Error("useModo fora de CadastroUsuarioProvider");
  return ctx;
}

/** Permite a um campo da tabela informar se tem alterações não salvas. */
export function useMarcarSujo() {
  return useModo().marcarSujo;
}

/** Edição dos campos ligada? Só vale com o modo edição ativo. */
export function useEdicaoUsuarios() {
  const { editando } = useModo();
  const { enabled } = useEditMode();
  return editando && enabled;
}

/** Exclusão de linhas ligada? Só vale com o modo edição ativo. */
export function useApagarUsuarios() {
  const { apagando } = useModo();
  const { enabled } = useEditMode();
  return apagando && enabled;
}

/** Envio de link de senha ligado? Só vale com o modo edição ativo. */
export function useEnviarLinkUsuarios() {
  const { enviando } = useModo();
  const { enabled } = useEditMode();
  return enviando && enabled;
}

/** Compartilha o estado dos modos (Cadastro, Editar, Apagar, Enviar link) entre a barra e a tabela. */
export function CadastroUsuarioProvider({ children }: { children: ReactNode }) {
  const [aberto, setAberto] = useState(false);
  const [editando, setEditando] = useState(false);
  const [apagando, setApagando] = useState(false);
  const [enviando, setEnviando] = useState(false);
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
    <ModoContext.Provider
      value={{
        aberto,
        setAberto,
        editando,
        setEditando,
        apagando,
        setApagando,
        enviando,
        setEnviando,
        marcarSujo,
        temEdicaoSuja: () => sujos.current.size > 0,
        versaoEdicao,
      }}
    >
      {children}
    </ModoContext.Provider>
  );
}

/** Switch de modo edição, na topbar. */
export function AcoesUsuarios() {
  return <EditModeToggle />;
}

/** Nome ou e-mail preenchidos? (O papel já vem selecionado, não conta.) */
function formularioSujo(form: HTMLFormElement | null): boolean {
  if (!form) return false;
  const dados = new FormData(form);
  return ["nome", "email"].some((c) => String(dados.get(c) ?? "").trim() !== "");
}

type Alvo = "cadastro" | "edicao" | "apagar" | "enviar" | "modo";

/**
 * Barra do modo edição de /usuarios-fac: expande logo abaixo da topbar e
 * abriga os botões Cadastro, Editar e Apagar (mesmo padrão de /professores).
 */
export function BarraEdicaoUsuarios({ cursos }: { cursos: CursoOpcao[] }) {
  const {
    aberto,
    setAberto,
    editando,
    setEditando,
    apagando,
    setApagando,
    enviando,
    setEnviando,
    temEdicaoSuja,
    versaoEdicao,
  } = useModo();
  const { enabled, toggle } = useEditMode();
  const formRef = useRef<HTMLFormElement>(null);
  // `alvo`: o que se quer fechar; `onde`: em qual painel a pergunta aparece
  // (o que tem as modificações não salvas).
  const [confirmando, setConfirmando] = useState<{
    alvo: Alvo;
    onde: "cadastro" | "edicao";
  } | null>(null);
  // Zera o formulário a cada abertura.
  const [chave, setChave] = useState(0);

  // Ao sair do modo edição (por qualquer caminho), todos os modos terminam.
  useEffect(() => {
    if (!enabled) {
      setAberto(false);
      setEditando(false);
      setApagando(false);
      setEnviando(false);
    }
  }, [enabled, setAberto, setEditando, setApagando, setEnviando]);

  // Qualquer nova modificação nos campos dispensa a pergunta pendente.
  const [versaoVista, setVersaoVista] = useState(versaoEdicao);
  if (versaoVista !== versaoEdicao) {
    setVersaoVista(versaoEdicao);
    setConfirmando(null);
  }

  function abrir() {
    setConfirmando(null);
    setChave((c) => c + 1);
    setAberto(true);
  }

  /** Executa o fechamento pedido, sem perguntar. */
  function executar(alvo: Alvo) {
    setConfirmando(null);
    if (alvo === "cadastro") setAberto(false);
    else if (alvo === "edicao") setEditando(false);
    else if (alvo === "apagar" || alvo === "enviar") {
      // Editar, Apagar e Enviar link são exclusivos: todos usam o clique nas linhas.
      setEditando(false);
      setApagando(alvo === "apagar");
      setEnviando(alvo === "enviar");
    } else {
      setAberto(false);
      setEditando(false);
      setApagando(false);
      setEnviando(false);
      toggle();
    }
  }

  /** Fecha direto se não há nada não salvo; senão pergunta antes de descartar. */
  function pedirFechamento(alvo: Alvo) {
    const cadastroSujo = aberto && formularioSujo(formRef.current);
    const edicaoSuja = editando && temEdicaoSuja();
    const pergunta =
      alvo === "cadastro"
        ? cadastroSujo && "cadastro"
        : alvo === "edicao" || alvo === "apagar" || alvo === "enviar"
          ? edicaoSuja && "edicao"
          : cadastroSujo
            ? "cadastro"
            : edicaoSuja && "edicao";
    if (pergunta) setConfirmando({ alvo, onde: pergunta });
    else executar(alvo);
  }

  const descartar = () => confirmando && executar(confirmando.alvo);
  // Com o aviso de descarte visível, os botões de salvar chamam atenção.
  useChamarAtencao(confirmando !== null);

  return (
    <BarraModoEdicao
      podeEditar
      onFechar={() => pedirFechamento("modo")}
      paineis={
        <>
          <Colapsavel aberto={aberto}>
            <div className="mx-auto max-w-6xl px-6">
              <hr className="border-ufsj-gray/30" />
              <div className="flex items-center gap-3 pt-4 pb-3">
                <h2 className="text-base font-semibold text-ink">
                  Cadastro de usuário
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
                  <UsuarioForm key={chave} cursos={cursos} formRef={formRef} />
                )}
              </div>
            </div>
          </Colapsavel>
          {/* Edição dos campos: Nome, Papel e Situação viram editáveis ao clicar. */}
          <Colapsavel aberto={editando}>
            <div className="mx-auto max-w-6xl px-6">
              <hr className="border-ufsj-gray/30" />
              <div className="flex items-center gap-3 pt-4 pb-1">
                <h2 className="text-base font-semibold text-ink">
                  Editar registro de usuário
                </h2>
                <div className="ml-auto flex items-center gap-3">
                  {confirmando?.onde === "edicao" && (
                    <PerguntaDescartar onDescartar={descartar} />
                  )}
                  <BotaoFechar rotulo="Fechar edição" onClick={() => pedirFechamento("edicao")} />
                </div>
              </div>
              <p className="pb-4 text-sm text-ufsj-gray">
                Clique no campo que deseja editar (nome, papel, curso ou situação)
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
          {/* Envio de link de senha: a linha clicada pede confirmação num modal. */}
          <Colapsavel aberto={enviando}>
            <div className="mx-auto max-w-6xl px-6">
              <hr className="border-ufsj-gray/30" />
              <div className="flex items-center gap-3 pt-4 pb-1">
                <h2 className="text-base font-semibold text-ink">
                  Enviar link de senha
                </h2>
                <div className="ml-auto">
                  <BotaoFechar rotulo="Fechar envio" onClick={() => setEnviando(false)} />
                </div>
              </div>
              <p className="pb-4 text-sm text-ufsj-gray">
                Selecione a linha do usuário que deve receber o link para
                definir ou redefinir a senha e então confirme
              </p>
            </div>
          </Colapsavel>
        </>
      }
    >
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
            setEnviando(false);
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
      <button
        type="button"
        onClick={() =>
          enviando ? setEnviando(false) : pedirFechamento("enviar")
        }
        aria-pressed={enviando}
        className={classesBotao({
          tom: enviando ? "critico" : "neutro",
          tamanho: "md",
        })}
      >
        Enviar link de senha
      </button>
    </BarraModoEdicao>
  );
}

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
