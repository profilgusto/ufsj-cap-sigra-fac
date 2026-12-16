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
import { BarraModoEdicao, Colapsavel } from "@/components/barra-modo-edicao";
import { classesBotao } from "@/components/botao";
import { BotaoFechar } from "@/components/botao-fechar";
import { BotaoAjuda, TextoAjuda, useAjuda } from "@/components/dica-ajuda";
import { bloquearSePendente } from "@/components/guarda-alteracoes";
import { IconeReinicio } from "./botoes-reinicio";

/**
 * Funcionalidade ativa na barra: coluna de links, análise dos planos
 * submetidos, aprovação dos validados, download dos aprovados em PDF, envio dos
 * PDFs assinados ou seleção para reinicializar o preenchimento.
 */
type Modo =
  | "link"
  | "revisao"
  | "aprovacao"
  | "baixar"
  | "subir"
  | "finalizados"
  | "reinicio"
  | null;

const ModoContext = createContext<{
  modo: Modo;
  setModo: (modo: Modo) => void;
  /**
   * Áreas dos painéis onde a tabela encaixa (via portal) os botões em massa:
   * eles dependem da seleção e das contagens, que vivem na tabela.
   */
  /** Sub-modo da Análise: coluna "Atribuído a" (botão "Atribuir Análise…"). */
  atribuindoRevisao: boolean;
  setAtribuindoRevisao: (atribuindo: boolean) => void;
  /** Área (comum aos dois sub-modos) onde a tabela encaixa Salvar/Descartar. */
  slotAtribuicao: HTMLElement | null;
  setSlotAtribuicao: (el: HTMLElement | null) => void;
  /** Área do sub-painel de sorteio onde a tabela encaixa participantes + Sortear. */
  slotSorteio: HTMLElement | null;
  setSlotSorteio: (el: HTMLElement | null) => void;
  slotLink: HTMLElement | null;
  setSlotLink: (el: HTMLElement | null) => void;
  slotBaixar: HTMLElement | null;
  setSlotBaixar: (el: HTMLElement | null) => void;
  slotAprovacao: HTMLElement | null;
  setSlotAprovacao: (el: HTMLElement | null) => void;
  slotFinalizados: HTMLElement | null;
  setSlotFinalizados: (el: HTMLElement | null) => void;
  slotReinicio: HTMLElement | null;
  setSlotReinicio: (el: HTMLElement | null) => void;
} | null>(null);

function useModoContext() {
  const ctx = useContext(ModoContext);
  if (!ctx) throw new Error("useModoPlanos fora de ModoPlanosProvider");
  return ctx;
}

/** Compartilha o botão ativo da barra (Link/Assinatura) com a tabela de planos. */
export function ModoPlanosProvider({ children }: { children: ReactNode }) {
  const [modo, setModoBruto] = useState<Modo>(null);
  const [atribuindoRevisao, setAtribuindoRevisao] = useState(false);
  const [slotAtribuicao, setSlotAtribuicao] = useState<HTMLElement | null>(null);
  const [slotSorteio, setSlotSorteio] = useState<HTMLElement | null>(null);
  // O sub-modo "Atribuir Análise…" só existe dentro da Análise: sair dela (ou
  // trocar de modo) o desliga.
  const forcarModo = (novo: Modo) => {
    setModoBruto(novo);
    if (novo !== "revisao") setAtribuindoRevisao(false);
  };
  // Trocar/fechar o modo com atribuições não salvas só abre o aviso.
  const setModo = (novo: Modo) => {
    if (novo !== "revisao" && bloquearSePendente()) return;
    forcarModo(novo);
  };
  // Fechar o sub-modo de atribuição também descartaria o rascunho.
  const alterarAtribuindo = (atribuindo: boolean) => {
    if (!atribuindo && bloquearSePendente()) return;
    setAtribuindoRevisao(atribuindo);
  };
  const [slotLink, setSlotLink] = useState<HTMLElement | null>(null);
  const [slotBaixar, setSlotBaixar] = useState<HTMLElement | null>(null);
  const [slotAprovacao, setSlotAprovacao] = useState<HTMLElement | null>(null);
  const [slotFinalizados, setSlotFinalizados] = useState<HTMLElement | null>(
    null,
  );
  const [slotReinicio, setSlotReinicio] = useState<HTMLElement | null>(null);
  const { enabled } = useEditMode();
  // Ao sair do modo edição (por qualquer caminho), a coluna ativa também some.
  useEffect(() => {
    if (!enabled) forcarModo(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);
  return (
    <ModoContext.Provider
      value={{
        modo,
        setModo,
        atribuindoRevisao,
        setAtribuindoRevisao: alterarAtribuindo,
        slotAtribuicao,
        setSlotAtribuicao,
        slotSorteio,
        setSlotSorteio,
        slotLink,
        setSlotLink,
        slotBaixar,
        setSlotBaixar,
        slotAprovacao,
        setSlotAprovacao,
        slotFinalizados,
        setSlotFinalizados,
        slotReinicio,
        setSlotReinicio,
      }}
    >
      {children}
    </ModoContext.Provider>
  );
}

/** Modo ativo na barra; só vale com o modo edição ligado. */
export function useModoPlanos(): Modo {
  const { modo } = useModoContext();
  const { enabled } = useEditMode();
  return enabled ? modo : null;
}

/** Coluna "Atribuído a" ligada? Só vale na Análise, com o modo edição ativo. */
export function useAtribuirRevisao(): boolean {
  const { modo, atribuindoRevisao } = useModoContext();
  const { enabled } = useEditMode();
  return enabled && modo === "revisao" && atribuindoRevisao;
}

/** Áreas dos painéis da barra, onde a tabela encaixa os botões em massa. */
export function useSlotsPlanos() {
  const {
    slotLink,
    slotBaixar,
    slotAprovacao,
    slotFinalizados,
    slotReinicio,
    slotAtribuicao,
    slotSorteio,
  } = useModoContext();
  return {
    slotLink,
    slotBaixar,
    slotAprovacao,
    slotFinalizados,
    slotReinicio,
    slotAtribuicao,
    slotSorteio,
  };
}

/**
 * Switch "Modo edição" na topbar. Quando ligado, a barra libera as colunas
 * "Link Preenchimento" e "Assinatura" e a tabela revela a coluna "Opções" (menu
 * kebab por linha). Apenas a coordenação do curso e o admin veem o switch; os
 * demais nem sabem que ele existe.
 */
export function PlanosAcoes({ podeEditar }: { podeEditar: boolean }) {
  useResetEditModeOnMount();

  if (!podeEditar) return null;

  return <EditModeToggle />;
}

/**
 * Barra do modo edição, sob a topbar: Link Preenchimento, Assinatura e
 * Reinicializar.
 */
export function BarraEdicaoPlanos({
  podeEditar,
  podeReiniciar,
}: {
  podeEditar: boolean;
  /** Reinicializar é restrito ao papel admin. */
  podeReiniciar: boolean;
}) {
  const {
    modo,
    setModo,
    atribuindoRevisao,
    setAtribuindoRevisao,
    setSlotAtribuicao,
    setSlotSorteio,
    setSlotLink,
    setSlotBaixar,
    setSlotAprovacao,
    setSlotFinalizados,
    setSlotReinicio,
  } = useModoContext();

  // Os modos são exclusivos: ativar um desliga o outro.
  const alternar = (alvo: Exclude<Modo, null>) =>
    setModo(modo === alvo ? null : alvo);
  const ajudaAtribuir = useAjuda();

  return (
    <BarraModoEdicao
      podeEditar={podeEditar}
      acoesDireita={
        podeReiniciar ? (
          <button
            type="button"
            onClick={() => alternar("reinicio")}
            aria-pressed={modo === "reinicio"}
            aria-label="Reinicializar preenchimento"
            className={classesBotao({
              tom: modo === "reinicio" ? "critico" : "neutro",
              tamanho: "icone",
              className: "group/reinicio relative",
            })}
          >
            <IconeReinicio />
            {/* Balão de dica: surge na hora (sem o atraso do title nativo). */}
            <span
              role="tooltip"
              className="pointer-events-none absolute right-0 top-full z-10 mt-1.5 whitespace-nowrap rounded-md bg-ufsj-gray px-2 py-1 text-[11px] font-medium text-white opacity-0 shadow-md transition-opacity duration-75 group-hover/reinicio:opacity-100 group-focus-visible/reinicio:opacity-100"
            >
              <span
                aria-hidden
                className="absolute -top-1 right-3 h-2 w-2 rotate-45 bg-ufsj-gray"
              />
              Reinicializar preenchimento dos planos
            </span>
          </button>
        ) : null
      }
      paineis={
        <>
          <Colapsavel aberto={modo === "link"}>
            <PainelModo
              titulo="Link Preenchimento"
              rotuloFechar="Fechar link"
              onFechar={() => setModo(null)}
              slotRef={setSlotLink}
            >
              Na coluna “Link”, copie o link de cada docente ou envie/reenvie-o
              por e-mail. Para enviar em massa, clique nas linhas que ainda
              aguardam o link (elas ficam em azul) e use os botões abaixo.
            </PainelModo>
          </Colapsavel>
          <Colapsavel aberto={modo === "revisao"}>
            <PainelModo
              titulo="Análise"
              rotuloFechar="Fechar análise"
              onFechar={() => setModo(null)}
              acoes={
                <button
                  type="button"
                  onClick={() => setAtribuindoRevisao(!atribuindoRevisao)}
                  aria-pressed={atribuindoRevisao}
                  className={classesBotao({
                    tom: atribuindoRevisao ? "critico" : "neutro",
                    tamanho: "sm",
                  })}
                >
                  Atribuir Análises
                </button>
              }
            >
              Os planos que aguardam análise ficam em amarelo. Clique na linha
              (ou no título da disciplina) para abrir o plano, devolvê-lo ao
              docente para revisão ou marcá-lo como válido (a aprovação vem
              depois, no modo “Aprovação”).
            </PainelModo>
            {/* Sub-painel da Análise: atribuição manual e sorteio das análises. */}
            <div className="mx-auto max-w-6xl px-6 pb-2">
              <Colapsavel aberto={atribuindoRevisao}>
                <div className="mt-1 rounded border border-ufsj-gray/30 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-ink">
                      Atribuir Análises
                    </h3>
                    <BotaoAjuda
                      aberto={ajudaAtribuir.aberta}
                      onClick={ajudaAtribuir.alternar}
                    />
                    <div className="ml-auto">
                      <BotaoFechar rotulo="Fechar atribuição" onClick={() => setAtribuindoRevisao(false)} />
                    </div>
                  </div>
                  <TextoAjuda aberta={ajudaAtribuir.aberta} className="pt-1">
                  <p>
                    Na coluna “Atribuído a”, clique em “+” e escolha um membro
                    do colegiado ou um(a) coordenador(a) deste curso, ou
                    ainda um admin, para entregar a análise daquele plano de ensino — só planos
                    submetidos (“Plano submetido” ou “Revisão submetida”)
                    recebem analista. Um plano pode
                    ter mais de uma pessoa atribuída. Para remover, clique no
                    nome da pessoa. Enquanto este modo estiver ativo, a linha
                    não abre mais o plano: use o título da disciplina.
                  </p>
                  <p className="mt-1">
                    As alterações, inclusive as do sorteio, são só um
                    rascunho: elas valem quando você clica em “Salvar
                    Atribuições”, e os membros atribuídos recebem então um
                    e-mail com o link da área de análise.
                  </p>
                  </TextoAjuda>
                  <SecaoSorteio ativa={atribuindoRevisao} slotRef={setSlotSorteio} />
                </div>
              </Colapsavel>
              {/* Salvar Atribuições / Descartar, encaixados pela tabela. */}
              <div ref={setSlotAtribuicao} className="mt-3 empty:hidden" />
            </div>
          </Colapsavel>
          <Colapsavel aberto={modo === "aprovacao"}>
            <PainelModo
              titulo="Aprovação"
              rotuloFechar="Fechar aprovação"
              onFechar={() => setModo(null)}
              slotRef={setSlotAprovacao}
            >
              Depois de validado na análise, o plano precisa ser aprovado em
              reunião de colegiado. Na coluna “Aprovação”, clique em “Aprovar”
              para registrar a aprovação de um plano validado; para aprovar
              vários de uma vez, clique nas linhas dos planos validados (elas
              ficam em azul) e use o botão abaixo. Só planos aprovados têm o
              PDF oficial liberado para download e assinatura.
            </PainelModo>
          </Colapsavel>
          <Colapsavel aberto={modo === "baixar"}>
            <PainelModo
              titulo="Baixar Aprovados em PDF"
              rotuloFechar="Fechar download"
              onFechar={() => setModo(null)}
              slotRef={setSlotBaixar}
            >
              Na coluna “Baixar PDF do Plano”, baixe o PDF oficial de um plano
              aprovado (ele é marcado como coletado para assinatura). Para
              baixar em massa, use os botões abaixo — e, para baixar só alguns,
              clique nas linhas dos planos aprovados (elas ficam em azul).
            </PainelModo>
          </Colapsavel>
          <Colapsavel aberto={modo === "subir"}>
            <PainelModo
              titulo="Subir Plano Assinado"
              rotuloFechar="Fechar envio"
              onFechar={() => setModo(null)}
            >
              Na coluna “Subir plano assinado”, arquive o PDF assinado de cada plano já
              coletado. Os planos ainda não baixados como aprovados aguardam a
              coleta.
            </PainelModo>
          </Colapsavel>
          <Colapsavel aberto={modo === "finalizados"}>
            <PainelModo
              titulo="Planos Finalizados"
              rotuloFechar="Fechar finalizados"
              onFechar={() => setModo(null)}
              slotRef={setSlotFinalizados}
            >
              Os planos finalizados são os que já têm o plano assinado arquivado
              no FAC. A tabela mostra só eles; baixe todos de uma vez pelo
              primeiro botão ou, clicando nas linhas desejadas (elas ficam em
              azul), baixe só os selecionados.
            </PainelModo>
          </Colapsavel>
          <Colapsavel aberto={podeReiniciar && modo === "reinicio"}>
            <PainelModo
              titulo="Reinicializar preenchimento"
              rotuloFechar="Fechar reinicialização"
              onFechar={() => setModo(null)}
              slotRef={setSlotReinicio}
            >
              Clique nas linhas dos planos que deseja reinicializar (elas ficam
              em azul), ou reinicialize todos de uma vez. O conteúdo digitado e
              os PDFs são apagados e o plano volta a aguardar um novo link. A
              ação é irreversível. Planos que já têm o PDF assinado arquivado
              não podem ser reinicializados.
            </PainelModo>
          </Colapsavel>
        </>
      }
    >
      <button
        type="button"
        onClick={() => alternar("link")}
        aria-pressed={modo === "link"}
        className={classesBotao({
          tom: modo === "link" ? "critico" : "neutro",
          tamanho: "md",
        })}
      >
        Link Preenchimento
      </button>
      <button
        type="button"
        onClick={() => alternar("revisao")}
        aria-pressed={modo === "revisao"}
        className={classesBotao({
          tom: modo === "revisao" ? "critico" : "neutro",
          tamanho: "md",
        })}
      >
        Análise
      </button>
      <button
        type="button"
        onClick={() => alternar("aprovacao")}
        aria-pressed={modo === "aprovacao"}
        className={classesBotao({
          tom: modo === "aprovacao" ? "critico" : "neutro",
          tamanho: "md",
        })}
      >
        Aprovação
      </button>
      <button
        type="button"
        onClick={() => alternar("baixar")}
        aria-pressed={modo === "baixar"}
        className={classesBotao({
          tom: modo === "baixar" ? "critico" : "neutro",
          tamanho: "md",
        })}
      >
        Baixar Aprovados em PDF
      </button>
      <button
        type="button"
        onClick={() => alternar("subir")}
        aria-pressed={modo === "subir"}
        className={classesBotao({
          tom: modo === "subir" ? "critico" : "neutro",
          tamanho: "md",
        })}
      >
        Subir Plano Assinado
      </button>
      <button
        type="button"
        onClick={() => alternar("finalizados")}
        aria-pressed={modo === "finalizados"}
        className={classesBotao({
          tom: modo === "finalizados" ? "critico" : "neutro",
          tamanho: "md",
        })}
      >
        Planos Finalizados
      </button>
    </BarraModoEdicao>
  );
}

function PainelModo({
  titulo,
  rotuloFechar,
  onFechar,
  slotRef,
  acoes,
  children,
}: {
  /** Botões de sub-ferramentas, na linha do título (logo após o "?"). */
  acoes?: ReactNode;
  titulo: string;
  rotuloFechar: string;
  onFechar: () => void;
  /** Recebe a área onde a tabela encaixa os botões em massa (se houver). */
  slotRef?: (el: HTMLElement | null) => void;
  children: ReactNode;
}) {
  const ajuda = useAjuda();
  return (
    <div className="mx-auto max-w-6xl px-6">
      <hr className="border-ufsj-gray/30" />
      <div className="flex items-center gap-2 pt-2 pb-0.5">
        <h2 className="text-base font-semibold text-ink">{titulo}</h2>
        <BotaoAjuda aberto={ajuda.aberta} onClick={ajuda.alternar} />
        {acoes && <div className="ml-2 flex items-center gap-2">{acoes}</div>}
        <div className="ml-auto">
          <BotaoFechar rotulo={rotuloFechar} onClick={onFechar} />
        </div>
      </div>
      <TextoAjuda aberta={ajuda.aberta} className="pb-2">
        <p>{children}</p>
      </TextoAjuda>
      {slotRef && <div ref={slotRef} className="pb-2" />}
    </div>
  );
}

/**
 * Seção colapsada "Sortear Atribuições", dentro do painel "Atribuir Análises":
 * fechada por padrão; ao clicar no título expande o descritivo do sorteio e a
 * área onde a tabela encaixa participantes + botão "Sortear". Volta a fechar
 * quando o painel de atribuição é fechado.
 */
function SecaoSorteio({
  ativa,
  slotRef,
}: {
  ativa: boolean;
  slotRef: (el: HTMLElement | null) => void;
}) {
  const [aberta, setAberta] = useState(false);
  const [ativaAnterior, setAtivaAnterior] = useState(ativa);
  if (ativaAnterior !== ativa) {
    setAtivaAnterior(ativa);
    if (!ativa) setAberta(false);
  }
  const ajuda = useAjuda();
  return (
    <div className="mt-2 rounded border border-ufsj-gray/30">
      <div className="flex items-center gap-2 px-4 py-1.5">
      <button
        type="button"
        onClick={() => setAberta(!aberta)}
        aria-expanded={aberta}
        className="flex items-center gap-2 text-left"
      >
        <span className="text-sm font-semibold text-ink">
          Sortear Atribuições
        </span>
        <svg
          width={16}
          height={16}
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
          className={`shrink-0 text-accent transition-transform ${
            aberta ? "" : "-rotate-90"
          }`}
        >
          <path d="M4 6 8 10 12 6" />
        </svg>
      </button>
      {aberta && (
        <BotaoAjuda aberto={ajuda.aberta} onClick={ajuda.alternar} />
      )}
      </div>
      <Colapsavel aberto={aberta}>
        <div className="px-4 pb-2">
          <TextoAjuda aberta={aberta && ajuda.aberta} className="pb-2">
            <p>
              Marque os membros que participam do sorteio e clique em “Sortear”.
              Os planos submetidos ainda sem analista são repartidos
              entre os participantes procurando equilibrar o total de análises
              de cada um no semestre — as já atribuídas contam.
            </p>
          </TextoAjuda>
          {/* Participantes + Sortear, encaixados pela tabela. */}
          <div ref={slotRef} className="empty:hidden" />
        </div>
      </Colapsavel>
    </div>
  );
}
