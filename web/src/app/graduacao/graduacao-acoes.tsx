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
  EditModeToggle,
  useEditMode,
  useResetEditModeOnMount,
} from "@/components/edit-mode";
import { Botao, classesBotao } from "@/components/botao";
import { BarraModoEdicao, Colapsavel } from "@/components/barra-modo-edicao";
import { CursoForm, cursoFormSujo } from "./curso-form";

const GraduacaoContext = createContext<{
  /** Formulário "Cadastrar Curso" expandido na barra. */
  cadastrando: boolean;
  setCadastrando: (cadastrando: boolean) => void;
} | null>(null);

function useGraduacaoModo() {
  const ctx = useContext(GraduacaoContext);
  if (!ctx) throw new Error("useGraduacaoModo fora de ModoGraduacaoProvider");
  return ctx;
}

/** Compartilha o estado do painel de cadastro entre a topbar e a barra. */
export function ModoGraduacaoProvider({ children }: { children: ReactNode }) {
  const [cadastrando, setCadastrando] = useState(false);
  useResetEditModeOnMount();
  return (
    <GraduacaoContext.Provider value={{ cadastrando, setCadastrando }}>
      {children}
    </GraduacaoContext.Provider>
  );
}

/** Switch de modo edição, na topbar. */
export function AcoesGraduacao({ podeEditar }: { podeEditar: boolean }) {
  if (!podeEditar) return null;
  return <EditModeToggle />;
}

/**
 * Barra do modo edição de /graduacao: expande logo abaixo da topbar e abriga o
 * botão "Cadastrar Curso", que expande o formulário de cadastro na própria barra.
 */
export function BarraEdicaoGraduacao({ podeEditar }: { podeEditar: boolean }) {
  const { cadastrando, setCadastrando } = useGraduacaoModo();
  const { enabled, toggle } = useEditMode();
  const formRef = useRef<HTMLFormElement>(null);
  // O que se quer fechar enquanto há campos preenchidos a descartar.
  const [confirmando, setConfirmando] = useState<"cadastro" | "modo" | null>(
    null,
  );
  // Remonta (zera) o formulário a cada abertura.
  const [chave, setChave] = useState(0);

  // Ao sair do modo edição (por qualquer caminho), o cadastro também fecha.
  useEffect(() => {
    if (!enabled) setCadastrando(false);
  }, [enabled, setCadastrando]);

  const fecharCadastro = useCallback(() => {
    setConfirmando(null);
    setCadastrando(false);
  }, [setCadastrando]);

  function abrir() {
    setChave((c) => c + 1);
    setConfirmando(null);
    setCadastrando(true);
  }

  /** Fecha direto se nada foi preenchido; senão pergunta antes de descartar. */
  function pedirFechamento(alvo: "cadastro" | "modo") {
    if (cadastrando && cursoFormSujo(formRef.current)) {
      setConfirmando(alvo);
      return;
    }
    executar(alvo);
  }

  function executar(alvo: "cadastro" | "modo") {
    fecharCadastro();
    if (alvo === "modo") toggle();
  }

  return (
    <BarraModoEdicao
      podeEditar={podeEditar}
      onFechar={() => pedirFechamento("modo")}
      paineis={
        <Colapsavel aberto={cadastrando}>
          <div className="mx-auto max-w-6xl px-6">
            <hr className="border-ufsj-gray/30" />
            <div className="flex items-center gap-3 pt-4 pb-3">
              <h2 className="text-base font-semibold text-ink">
                Cadastro de curso
              </h2>
              <div className="ml-auto flex items-center gap-3">
                {confirmando && (
                  <>
                    <div
                      role="alertdialog"
                      aria-label="Descartar modificações"
                      className="flex flex-wrap items-center gap-2 text-sm text-ink"
                    >
                      <span>Descartar as modificações não salvas?</span>
                      <Botao
                        tom="critico"
                        tamanho="xs"
                        onClick={() => executar(confirmando)}
                      >
                        Descartar
                      </Botao>
                    </div>
                    <span aria-hidden className="h-5 w-px bg-ufsj-gray/40" />
                  </>
                )}
                <Botao tamanho="xs" onClick={() => pedirFechamento("cadastro")}>
                  Fechar cadastro
                </Botao>
              </div>
            </div>
            {/* Voltar a editar dispensa a pergunta de descarte. */}
            <div className="pb-4" onInput={() => setConfirmando(null)}>
              {chave > 0 && (
                <CursoForm
                  key={chave}
                  embutido
                  formRef={formRef}
                  onSalvo={fecharCadastro}
                />
              )}
            </div>
          </div>
        </Colapsavel>
      }
    >
      <button
        type="button"
        onClick={cadastrando ? () => pedirFechamento("cadastro") : abrir}
        aria-expanded={cadastrando}
        className={classesBotao({
          tom: cadastrando ? "critico" : "neutro",
          tamanho: "md",
        })}
      >
        Cadastrar Curso
      </button>
    </BarraModoEdicao>
  );
}
