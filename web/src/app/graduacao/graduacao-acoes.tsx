"use client";

import { useCallback, useRef, useState, useTransition } from "react";
import { Botao, classesBotao } from "@/components/botao";
import { BotaoFechar } from "@/components/botao-fechar";
import { ModalConfirmacao } from "@/components/modal-confirmacao";
import { BarraModoEdicao, Colapsavel } from "@/components/barra-modo-edicao";
import { usePainelEdicao } from "@/components/painel-edicao";
import { CursoForm, cursoFormSujo } from "./curso-form";
import {
  apagarSemestre,
  ativarSemestre,
  criarProximoSemestre,
} from "./semestres-actions";
import { useChamarAtencao } from "@/components/guarda-alteracoes";

/**
 * Subbar do modo edição do bloco "Cursos do CAP": abriga o botão "Cadastrar
 * Curso", que expande o formulário de cadastro na própria subbar.
 */
export function BarraCursos() {
  const { editando, fechar, modo, setModo } = usePainelEdicao();
  const editandoCampos = modo === "edicao";
  const [cadastrando, setCadastrando] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  // O que se quer fechar enquanto há campos preenchidos a descartar.
  const [confirmando, setConfirmando] = useState<"cadastro" | "modo" | null>(
    null,
  );
  // Remonta (zera) o formulário a cada abertura.
  const [chave, setChave] = useState(0);

  // Ao sair do modo edição (por qualquer caminho), o cadastro também fecha.
  const [editandoAnterior, setEditandoAnterior] = useState(editando);
  if (editandoAnterior !== editando) {
    setEditandoAnterior(editando);
    if (!editando) {
      setCadastrando(false);
      setConfirmando(null);
    }
  }

  // Com o aviso de descarte visível, o botão de salvar chama atenção.
  useChamarAtencao(confirmando !== null);

  const fecharCadastro = useCallback(() => {
    setConfirmando(null);
    setCadastrando(false);
  }, []);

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
    if (alvo === "modo") fechar();
  }

  return (
    <BarraModoEdicao
      podeEditar
      compacta
      aberto={editando}
      onFechar={() => pedirFechamento("modo")}
      paineis={
        <>
        {/* Edição dos registros: os campos da tabela viram editáveis ao clicar. */}
        <Colapsavel aberto={editandoCampos}>
          <div className="px-4">
            <hr className="border-ufsj-gray/30" />
            <div className="flex items-center gap-3 pt-4 pb-1">
              <h3 className="text-base font-semibold text-ink">
                Editar registro de curso
              </h3>
              <div className="ml-auto">
                <BotaoFechar rotulo="Fechar edição" onClick={() => setModo(null)} />
              </div>
            </div>
            <p className="pb-4 text-sm text-ufsj-gray">
              Clique no campo que deseja editar. O(a) coordenador(a) é
              preenchido(a) automaticamente a partir dos usuários de papel
              coordenação do curso.
            </p>
          </div>
        </Colapsavel>
        <Colapsavel aberto={cadastrando}>
          <div className="px-4">
            <hr className="border-ufsj-gray/30" />
            <div className="flex items-center gap-3 pt-4 pb-3">
              <h3 className="text-base font-semibold text-ink">
                Cadastro de curso
              </h3>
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
                <BotaoFechar rotulo="Fechar cadastro" onClick={() => pedirFechamento("cadastro")} />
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
        </>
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
        Cadastro
      </button>
      <button
        type="button"
        onClick={() => setModo(editandoCampos ? null : "edicao")}
        aria-pressed={editandoCampos}
        className={classesBotao({
          tom: editandoCampos ? "critico" : "neutro",
          tamanho: "md",
        })}
      >
        Editar
      </button>
    </BarraModoEdicao>
  );
}

/**
 * Subbar do modo edição do bloco "Semestres letivos": o botão "Criar semestre"
 * expande um painel que já propõe (travado) o semestre seguinte ao mais recente.
 * O semestre vale para todos os cursos do CAP.
 */
export function BarraSemestres({
  proximo,
  podeApagar,
}: {
  /** Semestre que será criado (próximo ao mais recente). */
  proximo: { ano: number; numero: number };
  /** Só admin apaga semestres (o servidor confere de novo). */
  podeApagar: boolean;
}) {
  const { editando, fechar, modo, setModo } = usePainelEdicao();
  const [criando, setCriando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, iniciar] = useTransition();
  const alterandoVigente = modo === "vigente";
  const apagando = modo === "apagar";

  // Ao sair do modo edição (por qualquer caminho), o formulário também fecha.
  const [editandoAnterior, setEditandoAnterior] = useState(editando);
  if (editandoAnterior !== editando) {
    setEditandoAnterior(editando);
    if (!editando) setCriando(false);
  }

  function criar() {
    setErro(null);
    iniciar(async () => {
      const r = await criarProximoSemestre();
      setConfirmando(false);
      if (r.error) setErro(r.error);
      else setCriando(false);
    });
  }

  return (
    <>
    <BarraModoEdicao
      podeEditar
      compacta
      aberto={editando}
      onFechar={() => {
        setCriando(false);
        fechar();
      }}
      paineis={
        <>
        {/* Escolha do semestre vigente: as linhas da lista ficam clicáveis. */}
        <Colapsavel aberto={alterandoVigente}>
          <div className="px-4">
            <hr className="border-ufsj-gray/30" />
            <div className="flex items-center gap-3 pt-4 pb-1">
              <h3 className="text-base font-semibold text-ink">
                Alterar semestre vigente
              </h3>
              <div className="ml-auto">
                <BotaoFechar rotulo="Fechar alteração" onClick={() => setModo(null)} />
              </div>
            </div>
            <p className="pb-4 text-sm text-ufsj-gray">
              Selecione, na lista, o semestre que passará a ser o vigente de
              todos os cursos e então confirme.
            </p>
          </div>
        </Colapsavel>
        {/* Exclusão: a linha clicada pede confirmação num modal. */}
        <Colapsavel aberto={apagando}>
          <div className="px-4">
            <hr className="border-ufsj-gray/30" />
            <div className="flex items-center gap-3 pt-4 pb-1">
              <h3 className="text-base font-semibold text-ink">
                Apagar semestre
              </h3>
              <div className="ml-auto">
                <BotaoFechar rotulo="Fechar exclusão" onClick={() => setModo(null)} />
              </div>
            </div>
            <p className="pb-4 text-sm text-ufsj-gray">
              Selecione, na lista, o semestre que deseja apagar e então
              confirme. O semestre é removido de todos os cursos; não é
              possível apagar o vigente nem um semestre que já tenha ofertas ou
              solicitações.
            </p>
          </div>
        </Colapsavel>
        <Colapsavel aberto={criando}>
          <div className="px-4">
            <hr className="border-ufsj-gray/30" />
            <div className="flex items-center gap-3 pt-4 pb-3">
              <h3 className="text-base font-semibold text-ink">
                Criar semestre
              </h3>
              <div className="ml-auto">
                <BotaoFechar rotulo="Fechar criação" onClick={() => setCriando(false)} />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 pb-4">
              <span className="rounded border border-ufsj-gray/30 bg-ufsj-gray/10 px-3 py-2 text-sm font-semibold text-ink">
                {proximo.ano}/{proximo.numero}
              </span>
              <span className="text-sm text-ufsj-gray">
                Próximo semestre após o mais recente — criado para todos os
                cursos do CAP.
              </span>
              <button
                type="button"
                onClick={() => {
                  setErro(null);
                  setConfirmando(true);
                }}
                className={classesBotao({ tamanho: "lg" })}
              >
                Criar semestre
              </button>
            </div>
            {erro && (
              <p role="alert" className="pb-4 text-sm text-accent">
                {erro}
              </p>
            )}
          </div>
        </Colapsavel>
        </>
      }
    >
      <button
        type="button"
        onClick={() => {
          if (!criando) setModo(null);
          setCriando((v) => !v);
        }}
        aria-expanded={criando}
        className={classesBotao({
          tom: criando ? "critico" : "neutro",
          tamanho: "md",
        })}
      >
        Criar semestre
      </button>
      <button
        type="button"
        onClick={() => {
          setCriando(false);
          setModo(alterandoVigente ? null : "vigente");
        }}
        aria-pressed={alterandoVigente}
        className={classesBotao({
          tom: "modo-revisar",
          tamanho: "md",
        })}
      >
        Alterar vigente
      </button>
      {podeApagar && (
        <button
          type="button"
          onClick={() => {
            setCriando(false);
            setModo(apagando ? null : "apagar");
          }}
          aria-pressed={apagando}
          className={classesBotao({ tom: "modo-apagar", tamanho: "md" })}
        >
          Apagar
        </button>
      )}
    </BarraModoEdicao>
    {confirmando && (
      <ModalConfirmacao
        titulo={`Criar o semestre ${proximo.ano}/${proximo.numero}?`}
        rotuloConfirmar={salvando ? "Criando…" : "Criar semestre"}
        onCancelar={() => !salvando && setConfirmando(false)}
        onConfirmar={() => {
          if (!salvando) criar();
        }}
      >
        <span className="block">
          O semestre {proximo.ano}/{proximo.numero} será criado para todos os
          cursos do CAP.
        </span>
        <strong className="mt-2 block">
          A grade de PPC por período será herdada do semestre anterior: nos
          cursos com dois ou mais PPCs, o PPC da esquerda avança um período
          sobre o da direita.
        </strong>
      </ModalConfirmacao>
    )}
    </>
  );
}

/**
 * Lista de semestres letivos. Com "Alterar Vigente" ligado na subbar, as linhas
 * (exceto a do vigente) ficam clicáveis, em azul ao passar o mouse; o clique
 * pede confirmação antes de trocar o semestre vigente de todos os cursos.
 */
export function ListaSemestres({
  semestres,
}: {
  semestres: { ano: number; numero: number; vigente: boolean }[];
}) {
  const { editando, modo, setModo } = usePainelEdicao();
  const alterando = editando && modo === "vigente";
  const apagando = editando && modo === "apagar";
  const [alvo, setAlvo] = useState<{ ano: number; numero: number } | null>(null);
  const [alvoApagar, setAlvoApagar] = useState<{ ano: number; numero: number } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  // Sair do modo "Alterar vigente"/"Apagar" fecha a confirmação pendente.
  const alvoModal = alterando ? alvo : null;
  const alvoApagarModal = apagando ? alvoApagar : null;
  // Só os 6 semestres mais recentes (a lista vem do mais novo ao mais antigo);
  // o vigente aparece sempre, mesmo que seja mais antigo.
  const LIMITE = 6;
  const [todos, setTodos] = useState(false);
  const visiveis = todos
    ? semestres
    : semestres.filter((s, i) => i < LIMITE || s.vigente);
  const escondidos = semestres.length - visiveis.length;

  return (
    <>
      <ul className="divide-y divide-ufsj-gray/15 rounded-lg border border-ufsj-gray/30 bg-card shadow-sm">
        {visiveis.map((s) => {
          const clicavel = (alterando || apagando) && !s.vigente;
          return (
            <li
              key={`${s.ano}-${s.numero}`}
              onClick={
                clicavel
                  ? () => {
                      setErro(null);
                      if (apagando) setAlvoApagar(s);
                      else setAlvo(s);
                    }
                  : undefined
              }
              className={`flex items-center justify-between px-4 py-3 ${
                clicavel
                  ? apagando
                    ? "cursor-pointer hover:bg-ufsj-red/15"
                    : "cursor-pointer hover:bg-blue-500/15"
                  : ""
              }`}
            >
              <p className="font-medium">
                {s.ano}/{s.numero}
                {s.vigente && (
                  <span className="ml-3 rounded-full bg-green-100 px-3 py-0.5 text-xs font-medium text-green-800">
                    vigente
                  </span>
                )}
              </p>
            </li>
          );
        })}
        {semestres.length === 0 && (
          <li className="px-4 py-6 text-center text-ufsj-gray">
            Nenhum semestre criado. Ative o modo edição para criar o primeiro.
          </li>
        )}
        {(escondidos > 0 || (todos && semestres.length > LIMITE)) && (
          <li className="px-4 py-2 text-center">
            <button
              type="button"
              onClick={() => setTodos((v) => !v)}
              aria-expanded={todos}
              className="text-sm text-accent hover:underline"
            >
              {todos
                ? "Mostrar só os mais recentes"
                : `Mostrar todos (${escondidos} mais antigo${escondidos > 1 ? "s" : ""})`}
            </button>
          </li>
        )}
      </ul>
      {erro && (
        <p role="alert" className="text-sm text-accent">
          {erro}
        </p>
      )}
      {alvoApagarModal && (
        <ModalConfirmacao
          titulo={`Deseja mesmo apagar o semestre ${alvoApagarModal.ano}/${alvoApagarModal.numero}?`}
          rotuloConfirmar={pendente ? "Apagando…" : "Apagar"}
          onCancelar={() => setAlvoApagar(null)}
          onConfirmar={() => {
            if (pendente) return;
            iniciar(async () => {
              const r = await apagarSemestre(alvoApagarModal.ano, alvoApagarModal.numero);
              setAlvoApagar(null);
              if (r.error) setErro(r.error);
            });
          }}
        >
          Esta ação não pode ser desfeita. O semestre{" "}
          {alvoApagarModal.ano}/{alvoApagarModal.numero} será removido de todos
          os cursos do CAP, junto com a grade de PPC por período dele.
        </ModalConfirmacao>
      )}
      {alvoModal && (
        <ModalConfirmacao
          titulo={`Deseja mesmo alterar o semestre vigente para ${alvoModal.ano}/${alvoModal.numero}?`}
          rotuloConfirmar={pendente ? "Alterando…" : "Alterar vigente"}
          onCancelar={() => setAlvo(null)}
          onConfirmar={() => {
            if (pendente) return;
            iniciar(async () => {
              await ativarSemestre(alvoModal.ano, alvoModal.numero);
              setAlvo(null);
              setModo(null);
            });
          }}
        >
          O semestre vigente passa a ser {alvoModal.ano}/{alvoModal.numero} em
          todos os cursos do CAP. Ofertas, Planos de Ensino e Inscrição
          Periódica passarão a abrir nele.
        </ModalConfirmacao>
      )}
    </>
  );
}
