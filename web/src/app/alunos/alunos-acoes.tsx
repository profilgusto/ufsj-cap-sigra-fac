"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  EditModeToggle,
  useEditMode,
  useResetEditModeOnMount,
} from "@/components/edit-mode";
import { BarraModoEdicao, Colapsavel } from "@/components/barra-modo-edicao";
import { formularioSujo } from "../professores/professor-form";
import { AlunoForm } from "./aluno-form";
import {
  analisarListaDeAlunos,
  atualizarListaDeAlunos,
  type SyncFormState,
} from "./actions";
import type { AlunoResumo, PreviaSync } from "@/lib/alunos-sync";
import { Botao, classesBotao } from "@/components/botao";
import { BotaoFechar } from "@/components/botao-fechar";
import { useChamarAtencao } from "@/components/guarda-alteracoes";

type SyncContexto = {
  /** Curso exibido na página (alvo de cadastro e sincronização). */
  cursoId: string;
  /** Painel de cadastro de aluno aberto. */
  cadastroAberto: boolean;
  setCadastroAberto: (aberto: boolean) => void;
  /** Campos da tabela editáveis (botão "Editar" da barra). */
  editando: boolean;
  setEditando: (editando: boolean) => void;
  /** Linhas da tabela clicáveis para apagar (botão "Apagar" da barra). */
  apagando: boolean;
  setApagando: (apagando: boolean) => void;
  /** Campos da tabela com alterações não salvas. */
  marcarSujo: (id: string, sujo: boolean) => void;
  temEdicaoSuja: () => boolean;
  /** Muda a cada alteração no conjunto de campos sujos. */
  versaoEdicao: number;
  aberto: boolean;
  arquivo: File | null;
  previa: PreviaSync | null;
  erro: string | null;
  resultado: SyncFormState;
  pendente: boolean;
  inputRef: React.RefObject<HTMLInputElement | null>;
  abrir: () => void;
  fechar: () => void;
  analisar: (arquivo: File) => void;
  confirmar: () => void;
};

const Contexto = createContext<SyncContexto | null>(null);

function useSync() {
  const ctx = useContext(Contexto);
  if (!ctx) throw new Error("useSync fora de SyncAlunosProvider");
  return ctx;
}

/** Permite a um campo da tabela informar se tem alterações não salvas. */
export function useMarcarSujo() {
  return useSync().marcarSujo;
}

/** Edição dos registros ligada? Só vale com o modo edição ativo. */
export function useEdicaoRegistros() {
  const { editando } = useSync();
  const { enabled } = useEditMode();
  return editando && enabled;
}

/** Exclusão de registros ligada? Só vale com o modo edição ativo. */
export function useApagarRegistros() {
  const { apagando } = useSync();
  const { enabled } = useEditMode();
  return apagando && enabled;
}

/**
 * Estado compartilhado da sincronização de alunos via PDF: o botão que abre o
 * modal vive na topbar, mas o modal e o banner de resultado são exibidos no
 * corpo da página — este provider mantém os três em sincronia.
 *
 * Etapa 1 (dry-run): valida/extrai o PDF e mostra a prévia do que mudaria.
 * Etapa 2: só após confirmação manual, grava. A extração é estrita
 * (src/lib/alunos-pdf.ts): um PDF que não seja exatamente esse relatório vira
 * erro e o banco não é tocado.
 */
export function SyncAlunosProvider({
  cursoId,
  children,
}: {
  /** Curso ao qual a sincronização se aplica (o exibido na página). */
  cursoId: string;
  children: ReactNode;
}) {
  useResetEditModeOnMount();
  const inputRef = useRef<HTMLInputElement>(null);
  const [aberto, setAberto] = useState(false);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [previa, setPrevia] = useState<PreviaSync | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [resultado, setResultado] = useState<SyncFormState>(undefined);
  const [pendente, iniciar] = useTransition();
  const [cadastroAberto, setCadastroAberto] = useState(false);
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

  const analisar = (novo: File) => {
    setArquivo(novo);
    setErro(null);
    setPrevia(null);
    iniciar(async () => {
      const formData = new FormData();
      formData.set("pdf", novo);
      formData.set("cursoId", cursoId);
      const r = await analisarListaDeAlunos(formData);
      if (r.ok) setPrevia(r.previa);
      else setErro(r.error);
    });
  };

  const confirmar = () => {
    if (!arquivo) return;
    setErro(null);
    iniciar(async () => {
      const formData = new FormData();
      formData.set("pdf", arquivo);
      formData.set("cursoId", cursoId);
      const r = await atualizarListaDeAlunos(undefined, formData);
      setResultado(r);
      if (r?.ok) setAberto(false);
      else if (r) setErro(r.error);
    });
  };

  useEffect(() => {
    if (!aberto) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !pendente) setAberto(false);
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [aberto, pendente]);

  const abrir = () => {
    setArquivo(null);
    setPrevia(null);
    setErro(null);
    setResultado(undefined);
    setAberto(true);
  };

  return (
    <Contexto.Provider
      value={{
        cursoId,
        cadastroAberto,
        setCadastroAberto,
        editando,
        setEditando,
        apagando,
        setApagando,
        marcarSujo,
        temEdicaoSuja: () => sujos.current.size > 0,
        versaoEdicao,
        aberto,
        arquivo,
        previa,
        erro,
        resultado,
        pendente,
        inputRef,
        abrir,
        fechar: () => setAberto(false),
        analisar,
        confirmar,
      }}
    >
      {children}
      {aberto && <ModalUpload />}
    </Contexto.Provider>
  );
}

/** Switch de modo edição, na topbar. */
export function AcoesAlunos({ podeEditar }: { podeEditar: boolean }) {
  if (!podeEditar) return null;
  return <EditModeToggle />;
}

type Alvo = "cadastro" | "edicao" | "apagar" | "modo";

/**
 * Barra do modo edição, sob a topbar: "Atualizar lista (PDF)" e os painéis de
 * cadastro, edição e exclusão de registros (mesmo esquema de /professores).
 */
export function BarraEdicaoAlunos({ podeEditar }: { podeEditar: boolean }) {
  const {
    abrir: abrirUpload,
    cadastroAberto: aberto,
    setCadastroAberto: alternar,
    editando,
    setEditando,
    apagando,
    setApagando,
    temEdicaoSuja,
    versaoEdicao,
  } = useSync();
  const { enabled, toggle } = useEditMode();
  const formRef = useRef<HTMLFormElement>(null);
  // `alvo`: o que se quer fechar; `onde`: em qual painel a pergunta aparece.
  const [pedido, setConfirmando] = useState<{
    alvo: Alvo;
    onde: "cadastro" | "edicao";
    versao: number;
  } | null>(null);
  // Qualquer nova modificação nos campos dispensa a pergunta pendente.
  const confirmando = pedido?.versao === versaoEdicao ? pedido : null;
  // Com o aviso de descarte visível, os botões de salvar chamam atenção.
  useChamarAtencao(confirmando !== null);
  const [chave, setChave] = useState(0);

  // Ao sair do modo edição (por qualquer caminho), tudo se fecha.
  useEffect(() => {
    if (!enabled) {
      setEditando(false);
      setApagando(false);
      alternar(false);
    }
  }, [enabled, setEditando, setApagando, alternar]);

  const fechar = useCallback(() => {
    setConfirmando(null);
    alternar(false);
  }, [alternar]);

  function executar(alvo: Alvo) {
    setConfirmando(null);
    if (alvo === "cadastro") fechar();
    else if (alvo === "edicao") setEditando(false);
    else if (alvo === "apagar") {
      // Editar e Apagar são exclusivos: ambos usam o clique nas linhas.
      setEditando(false);
      setApagando(true);
    } else {
      fechar();
      setEditando(false);
      setApagando(false);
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
        : alvo === "edicao" || alvo === "apagar"
          ? edicaoSuja && "edicao"
          : cadastroSujo
            ? "cadastro"
            : edicaoSuja && "edicao";
    if (pergunta) setConfirmando({ alvo, onde: pergunta, versao: versaoEdicao });
    else executar(alvo);
  }

  const paineis = (
    <>
      <Colapsavel aberto={aberto}>
        <div className="mx-auto max-w-6xl px-6">
          <hr className="border-ufsj-gray/30" />
          <div className="flex items-center gap-3 pt-4 pb-3">
            <h2 className="text-base font-semibold text-ink">
              Cadastro de aluno(a)
            </h2>
            <div className="ml-auto flex items-center gap-3">
              {confirmando?.onde === "cadastro" && (
                <PerguntaDescartar
                  onDescartar={() => confirmando && executar(confirmando.alvo)}
                />
              )}
              <BotaoFechar rotulo="Fechar cadastro" onClick={() => pedirFechamento("cadastro")} />
            </div>
          </div>
          {/* Voltar a editar dispensa a pergunta de descarte. */}
          <div className="pb-4" onInput={() => setConfirmando(null)}>
            {chave > 0 && (
              <AlunoForm key={chave} formRef={formRef} onSalvo={fechar} />
            )}
          </div>
        </div>
      </Colapsavel>
      <Colapsavel aberto={editando}>
        <div className="mx-auto max-w-6xl px-6">
          <hr className="border-ufsj-gray/30" />
          <div className="flex items-center gap-3 pt-4 pb-1">
            <h2 className="text-base font-semibold text-ink">
              Editar registro de aluno(a)
            </h2>
            <div className="ml-auto flex items-center gap-3">
              {confirmando?.onde === "edicao" && (
                <PerguntaDescartar
                  onDescartar={() => confirmando && executar(confirmando.alvo)}
                />
              )}
              <BotaoFechar rotulo="Fechar edição" onClick={() => pedirFechamento("edicao")} />
            </div>
          </div>
          <p className="pb-4 text-sm text-ufsj-gray">
            Clique no campo que deseja editar
          </p>
        </div>
      </Colapsavel>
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
            Selecione a linha de registro que deseja remover e então confirme
          </p>
        </div>
      </Colapsavel>
    </>
  );

  return (
    <BarraModoEdicao
      podeEditar={podeEditar}
      onFechar={() => pedirFechamento("modo")}
      paineis={paineis}
    >
      <button
        type="button"
        onClick={
          aberto
            ? () => pedirFechamento("cadastro")
            : () => {
                setChave((c) => c + 1);
                alternar(true);
              }
        }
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
        onClick={abrirUpload}
        className={classesBotao({ tom: "neutro", tamanho: "md" })}
      >
        Atualizar lista (PDF)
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

/** Banner de sucesso, exibido no corpo da página após uma sincronização. */
export function BannerResultadoSync() {
  const { resultado } = useSync();
  if (!resultado?.ok) return null;
  return (
    <div className="mx-auto max-w-6xl px-6 pt-6">
      <p className="rounded border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
        Lista sincronizada: {resultado.resultado.total} discentes com vínculo
        — {resultado.resultado.inseridos} inserido(s),{" "}
        {resultado.resultado.atualizados} atualizado(s),{" "}
        {resultado.resultado.removidos} removido(s).
      </p>
    </div>
  );
}

/**
 * Modal de upload em duas telas: instruções + seleção do PDF e, com a prévia
 * carregada, as colunas de remoção/adição com o botão de confirmação.
 */
function ModalUpload() {
  const {
    inputRef,
    previa,
    erro,
    pendente,
    analisar,
    confirmar,
    fechar,
  } = useSync();

  if (typeof document === "undefined") return null;

  const escolherArquivo = () => {
    // Zera o valor para reescolher o mesmo arquivo disparar onChange.
    if (inputRef.current) inputRef.current.value = "";
    inputRef.current?.click();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onPointerDown={(e) => {
        // Clicar no fundo esmaecido fecha (mas não durante uma operação).
        if (e.target === e.currentTarget && !pendente) fechar();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-upload-alunos"
        className={`w-full ${previa ? "max-w-3xl" : "max-w-lg"} rounded-lg border border-ufsj-gray/30 bg-card p-6 text-ink shadow-xl`}
      >
        <h2 id="titulo-upload-alunos" className="text-center text-lg font-bold">
          Upload — PDF com lista de alunos
        </h2>

        <input
          ref={inputRef}
          type="file"
          name="pdf"
          accept="application/pdf"
          className="hidden"
          onChange={(e) => {
            const arquivo = e.target.files?.[0];
            if (arquivo) analisar(arquivo);
          }}
        />

        {previa ? (
          <PreviaImportacao
            previa={previa}
            erro={erro}
            pendente={pendente}
            onConfirmar={confirmar}
            onTrocar={escolherArquivo}
            onFechar={fechar}
          />
        ) : (
          <>
            <p className="mt-4 text-sm leading-relaxed text-ink/80">
              Esta funcionalidade permite atualizar a lista de alunos do curso no
              banco de dados do FAC utilizando <strong>exclusivamente</strong> o
              PDF da lista de e-mail dos alunos com vínculo gerada pelo SIGAA.
              Para gerar o PDF adequado, na área de coordenador do SIGAA, vá em{" "}
              <em>
                Relatórios → Discentes → Lista de E-mail dos Alunos com Vínculo
              </em>
              ; na página que abrir, role até o final e clique em{" "}
              <em>Imprimir</em>, salvando a impressão como PDF. Faça o upload
              deste PDF utilizando o botão abaixo.
            </p>

            <CaixaErro erro={erro} />

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={fechar}
                disabled={pendente}
                className={classesBotao({ tamanho: "md" })}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={escolherArquivo}
                disabled={pendente}
                className={classesBotao({ tamanho: "md" })}
              >
                {pendente ? "Analisando…" : "Selecionar PDF"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** Tela de conferência: colunas a remover/adicionar e botão de confirmação. */
function PreviaImportacao({
  previa,
  erro,
  pendente,
  onConfirmar,
  onTrocar,
  onFechar,
}: {
  previa: PreviaSync;
  erro: string | null;
  pendente: boolean;
  onConfirmar: () => void;
  onTrocar: () => void;
  onFechar: () => void;
}) {
  const semMudancas =
    previa.adicionar.length === 0 &&
    previa.remover.length === 0 &&
    previa.atualizar === 0;

  return (
    <>
      <p className="mt-4 text-sm text-ink/80">
        Confira as mudanças antes de aplicar. A lista passará a ter{" "}
        <strong>{previa.total}</strong> discente(s) com vínculo.
        {previa.atualizar > 0 && (
          <> {previa.atualizar} registro(s) terão dados atualizados.</>
        )}
      </p>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <ColunaAlunos
          titulo="Serão removidos"
          alunos={previa.remover}
          cor="red"
        />
        <ColunaAlunos
          titulo="Serão adicionados"
          alunos={previa.adicionar}
          cor="emerald"
        />
      </div>

      <CaixaErro erro={erro} />

      <div className="mt-6 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onTrocar}
          disabled={pendente}
          className={classesBotao({ tamanho: "md" })}
        >
          Enviar outro PDF
        </button>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onFechar}
            disabled={pendente}
            className={classesBotao({ tamanho: "md" })}
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirmar}
            disabled={pendente || semMudancas}
            className={classesBotao({ tom: "confirmar", tamanho: "md" })}
          >
            {pendente
              ? "Importando…"
              : semMudancas
                ? "Nada a importar"
                : "Confirmar importação"}
          </button>
        </div>
      </div>
    </>
  );
}

/**
 * Caixa de erro do upload: uma mensagem humana orientando a nova tentativa e,
 * abaixo, o detalhe técnico devolvido pela extração (para diagnóstico).
 */
function CaixaErro({ erro }: { erro: string | null }) {
  if (!erro) return null;
  return (
    <div className="mt-4 rounded border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-200">
      <p className="font-medium">
        O PDF enviado não é válido. Por gentileza, clique em{" "}
        <strong>Selecionar PDF</strong> para enviar um arquivo no formato
        correto. Veja as instruções acima sobre como gerar no SIGAA o PDF
        adequado para importação.
      </p>
      <p className="mt-2 border-t border-red-300/60 pt-2 text-xs text-red-800/80 dark:border-red-800/60 dark:text-red-300/70">
        Detalhe técnico: {erro}
      </p>
    </div>
  );
}

/** Uma coluna da prévia (a remover ou a adicionar), com contagem e lista. */
function ColunaAlunos({
  titulo,
  alunos,
  cor,
}: {
  titulo: string;
  alunos: AlunoResumo[];
  cor: "red" | "emerald";
}) {
  const acento =
    cor === "red"
      ? "text-red-700 dark:text-red-300"
      : "text-emerald-700 dark:text-emerald-300";
  return (
    <div className="rounded-lg border border-ufsj-gray/25">
      <div
        className={`border-b border-ufsj-gray/25 px-3 py-2 text-sm font-bold ${acento}`}
      >
        {titulo} ({alunos.length})
      </div>
      <ul className="max-h-64 divide-y divide-ufsj-gray/15 overflow-y-auto text-sm">
        {alunos.length === 0 ? (
          <li className="px-3 py-2 text-ink/50">Nenhum</li>
        ) : (
          alunos.map((a) => (
            <li key={a.matricula} className="px-3 py-2">
              <div className="font-medium">{a.nome}</div>
              <div className="text-xs text-ink/60">
                {a.matricula}
                {a.periodoIngresso ? ` · ingresso ${a.periodoIngresso}` : ""}
              </div>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}

/** Curso exibido na página, para o formulário de cadastro. */
export function useCursoIdAlunos() {
  return useSync().cursoId;
}
