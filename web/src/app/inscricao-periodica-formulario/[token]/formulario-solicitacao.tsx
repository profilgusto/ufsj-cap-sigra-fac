"use client";

import { useActionState, useMemo, useState } from "react";
import { ChipSelect } from "@/app/disciplinas/nova/chip-select";
import type { TipoSolicitacao } from "@/db/schema";
import type { DiscenteIdentificado } from "@/lib/discente";
import type { DisciplinaOpcao } from "@/lib/disciplinas-opcoes";
import {
  DESCRICAO_TIPO,
  MAX_ANEXO_BYTES,
  NEGATIVA_OPCIONAL,
  ROTULO_TIPO,
} from "@/lib/solicitacoes";
import { enviarSolicitacao, type SolicitacaoFormState } from "./actions";
import { classesBotao } from "@/components/botao";

// Renderiza texto com links inline [rótulo](url). Sem dependência de markdown.
function comLinks(texto: string): React.ReactNode[] {
  const partes: React.ReactNode[] = [];
  const re = /\[([^\]]+)\]\(([^)]+)\)/g;
  let ultimo = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(texto))) {
    if (m.index > ultimo) partes.push(texto.slice(ultimo, m.index));
    partes.push(
      <a
        key={m.index}
        href={m[2]}
        target="_blank"
        rel="noopener noreferrer"
        className="underline hover:opacity-80"
      >
        {m[1]}
      </a>,
    );
    ultimo = m.index + m[0].length;
  }
  if (ultimo < texto.length) partes.push(texto.slice(ultimo));
  return partes;
}

const inputClass =
  "w-full rounded border border-ufsj-gray/40 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-ufsj-red/40";
// Campos travados (nome/matrícula vindos da lista do SIGAA): visualmente
// inertes e não editáveis, mas ainda enviados no submit (readOnly, não disabled).
const lockedClass =
  "cursor-not-allowed bg-ufsj-gray/10 text-ufsj-gray focus:ring-0";
// O ChipSelect não recebe foco no container; sem outline-none/ring, então
// reaproveitamos apenas a borda/box do input.
const chipBoxClass =
  "min-h-[42px] w-full rounded border border-ufsj-gray/40 px-2 py-1.5 normal-case";
const labelClass = "block text-sm font-medium";

const TIPOS = Object.keys(ROTULO_TIPO) as TipoSolicitacao[];

// Tipos que pedem a(s) disciplina(s) de matrícula.
const PEDE_MATRICULA: TipoSolicitacao[] = [
  "quebra_pre_requisito",
  "inconsistencia_historico",
  "extrapolacao_carga_horaria",
  "primeiro_periodo_vagas",
];
// Tipos que pedem a disciplina cujo pré-requisito será quebrado.
const PEDE_QUEBRA: TipoSolicitacao[] = [
  "quebra_pre_requisito",
  "inconsistencia_historico",
];

// `id` só existe no cliente (chave estável de linha para o React — necessária
// porque o ChipSelect do curso é não controlado; sem ela, remover uma linha
// do meio faria as linhas seguintes reaproveitarem o chip selecionado da
// linha anterior). Não é enviado ao servidor.
type OptativaItem = { id: string; curso: string; nome: string; codigo: string };
function novaOptativa(): OptativaItem {
  return { id: crypto.randomUUID(), curso: "", nome: "", codigo: "" };
}

const DECLARACAO =
  "Declaro que as informações acima prestadas são verdadeiras e assumo a " +
  "inteira responsabilidade por elas.";

function CampoArquivo({
  name,
  rotulo,
  accept,
  required,
  dica,
  onChange,
}: {
  name: string;
  rotulo: string;
  accept: string;
  required?: boolean;
  dica: string;
  onChange?: (file: File | null) => void;
}) {
  // O texto do controle nativo ("Choose File/No file chosen") segue o idioma do
  // navegador e não é traduzível via HTML. Escondemos o input (sr-only, ainda
  // focável para a validação nativa) e usamos um botão/label em português.
  const [nomeArquivo, setNomeArquivo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  return (
    <div>
      <label htmlFor={name} className={labelClass}>
        {rotulo}
        {required ? " *" : " (opcional)"}
      </label>
      <p className="text-xs text-ufsj-gray">{dica}</p>
      <div className="mt-2 flex items-center gap-3">
        <label
          htmlFor={name}
          className={classesBotao({ tamanho: "md", className: "cursor-pointer" })}
        >
          Escolher arquivo
        </label>
        <span className="min-w-0 truncate text-sm text-ufsj-gray">
          {nomeArquivo ?? "Nenhum arquivo selecionado"}
        </span>
      </div>
      <input
        id={name}
        name={name}
        type="file"
        accept={accept}
        required={required}
        onChange={(e) => {
          const input = e.currentTarget;
          const f = input.files?.[0] ?? null;
          // Feedback imediato: arquivo vazio ou acima do limite é descartado
          // (o servidor revalida), em vez de travar o restante do formulário.
          if (f && (f.size === 0 || f.size > MAX_ANEXO_BYTES)) {
            setErro(
              f.size === 0
                ? `O arquivo "${f.name}" está vazio.`
                : `O arquivo "${f.name}" excede o limite de 10 MB.`,
            );
            input.value = "";
            setNomeArquivo(null);
            onChange?.(null);
            return;
          }
          setErro(null);
          setNomeArquivo(f?.name ?? null);
          onChange?.(f);
        }}
        className="sr-only"
      />
      {erro && (
        <p role="alert" className="mt-1 text-sm text-accent">
          {erro}
        </p>
      )}
    </div>
  );
}

/** Arquivo presente e dentro do limite de tamanho. */
function arquivoOk(f: File | null): boolean {
  return f !== null && f.size > 0 && f.size <= MAX_ANEXO_BYTES;
}

/** Solicitações já enviadas por este email no semestre (para o aviso de reenvio). */
export type SolicitacaoEnviada = {
  protocolo: string;
  tipo: TipoSolicitacao;
  tipoOutro: string | null;
};

export function FormularioSolicitacao({
  token,
  email,
  discente,
  disciplinas,
  cursosOptativas,
  jaEnviadas,
}: {
  token: string;
  email: string;
  discente: DiscenteIdentificado | null;
  disciplinas: DisciplinaOpcao[];
  /** Cursos do CAP ofertantes de optativas (todos menos o do discente). */
  cursosOptativas: string[];
  jaEnviadas: SolicitacaoEnviada[];
}) {
  const [state, action, pending] = useActionState<
    SolicitacaoFormState,
    FormData
  >(enviarSolicitacao.bind(null, token), undefined);

  // Identificação (travada quando o discente vem da lista do SIGAA).
  const [nome, setNome] = useState(discente?.nome ?? "");
  const [matricula, setMatricula] = useState(discente?.matricula ?? "");

  const [tipo, setTipo] = useState<TipoSolicitacao | "">("");
  const [erroArquivo, setErroArquivo] = useState<string | null>(null);

  // Anexos (controlados apenas para habilitar/exibir seções progressivamente).
  const [historico, setHistorico] = useState<File | null>(null);
  const [negativa, setNegativa] = useState<File | null>(null);

  // Campos específicos do tipo (para calcular a validade do formulário).
  const [matriculaSel, setMatriculaSel] = useState<string[]>([]);
  const [outroMatriculaSel, setOutroMatriculaSel] = useState<string[]>([]);
  const [quebraSel, setQuebraSel] = useState<string[]>([]);
  const [optativas, setOptativas] = useState<OptativaItem[]>([novaOptativa()]);
  const [tipoOutro, setTipoOutro] = useState("");
  const [relato, setRelato] = useState("");
  const [aceite, setAceite] = useState(false);

  const opcoesTodas = useMemo(
    () =>
      disciplinas.map(({ value, label, hint }) => ({ value, label, hint })),
    [disciplinas],
  );
  const opcoesPrimeiroPeriodo = useMemo(
    () =>
      disciplinas
        .filter((d) => d.primeiroPeriodo)
        .map(({ value, label, hint }) => ({ value, label, hint })),
    [disciplinas],
  );
  // Mapa value → pré-requisitos, para derivar as opções de quebra.
  const preReqPorValue = useMemo(
    () => new Map(disciplinas.map((d) => [d.value, d.preRequisitos])),
    [disciplinas],
  );
  // União (sem repetição) dos pré-requisitos das disciplinas de matrícula
  // escolhidas — as opções do campo de quebra de pré-requisito.
  const preReqOpcoes = useMemo(() => {
    const set = new Set<string>();
    for (const v of matriculaSel)
      for (const pr of preReqPorValue.get(v) ?? []) set.add(pr);
    return [...set];
  }, [matriculaSel, preReqPorValue]);

  if (state?.ok) {
    return (
      <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-6 py-10 text-center shadow-sm">
        <h2 className="text-lg font-bold text-emerald-800">
          Solicitação enviada!
        </h2>
        <p className="mt-3 text-sm text-emerald-800">
          Guarde o número de protocolo:
        </p>
        <p className="mt-2 font-mono text-2xl font-bold text-emerald-900">
          {state.protocolo}
        </p>
        <p className="mt-4 text-sm text-emerald-800">
          Enviamos um email de confirmação para <strong>{email}</strong>. O
          parecer da coordenação também chegará por e-mail.
        </p>
        <p className="mt-4 text-sm">
          <a href="." className="text-emerald-900 underline hover:opacity-80">
            Registrar outra solicitação →
          </a>
        </p>
      </div>
    );
  }

  // Valida o tamanho dos arquivos antes do submit (o servidor revalida).
  function aoSubmeter(e: React.FormEvent<HTMLFormElement>) {
    setErroArquivo(null);
    for (const input of e.currentTarget.querySelectorAll<HTMLInputElement>(
      'input[type="file"]',
    )) {
      const f = input.files?.[0];
      if (f && f.size > MAX_ANEXO_BYTES) {
        e.preventDefault();
        setErroArquivo(`O arquivo "${f.name}" excede o limite de 10 MB.`);
        return;
      }
    }
  }

  // Ao trocar o tipo, zera os campos específicos (o bloco é remontado via key).
  function trocarTipo(novo: TipoSolicitacao | "") {
    setTipo(novo);
    setMatriculaSel([]);
    setOutroMatriculaSel([]);
    setQuebraSel([]);
    setOptativas([novaOptativa()]);
    setTipoOutro("");
    setRelato("");
  }

  function atualizarOptativa(
    id: string,
    campo: "curso" | "nome" | "codigo",
    valor: string,
  ) {
    setOptativas((prev) =>
      prev.map((op) => (op.id === id ? { ...op, [campo]: valor } : op)),
    );
  }

  function adicionarOptativa() {
    setOptativas((prev) => [...prev, novaOptativa()]);
  }

  function removerOptativa(id: string) {
    setOptativas((prev) => prev.filter((op) => op.id !== id));
  }

  // Atualiza as disciplinas de matrícula. Na quebra de pré-requisito, as opções
  // de quebra derivam dessa seleção, então descarta os pré-requisitos que
  // deixaram de existir (disciplina removida cujos pré-req não vêm de outra).
  function trocarMatricula(vals: string[]) {
    setMatriculaSel(vals);
    if (tipo === "quebra_pre_requisito") {
      const disponiveis = new Set<string>();
      for (const v of vals)
        for (const pr of preReqPorValue.get(v) ?? []) disponiveis.add(pr);
      setQuebraSel((prev) => prev.filter((p) => disponiveis.has(p)));
    }
  }

  function alternarQuebra(pr: string) {
    setQuebraSel((prev) =>
      prev.includes(pr) ? prev.filter((p) => p !== pr) : [...prev, pr],
    );
  }

  // O histórico é sempre exigido e libera a escolha do tipo; já o print da
  // negativa só é exigido em alguns tipos, então só pode ser cobrado depois.
  const historicoOk = arquivoOk(historico);
  const pedeNegativa = tipo !== "" && !NEGATIVA_OPCIONAL.includes(tipo);
  const anexosObrigatoriosOk =
    historicoOk && (!pedeNegativa || arquivoOk(negativa));
  const pedeMatricula = tipo !== "" && PEDE_MATRICULA.includes(tipo);
  const pedeQuebra = tipo !== "" && PEDE_QUEBRA.includes(tipo);
  const isPrimeiroPeriodo = tipo === "primeiro_periodo_vagas";
  const isOptativa = tipo === "optativa_outro_curso";
  const isOutro = tipo === "outro";
  const isExtrapolacao = tipo === "extrapolacao_carga_horaria";

  // Campos específicos do tipo completos?
  function camposTipoOk(): boolean {
    if (tipo === "") return false;
    if (pedeMatricula && matriculaSel.length === 0) return false;
    if (pedeQuebra && quebraSel.length === 0) return false;
    if ((pedeQuebra || isExtrapolacao) && relato.trim().length < 20)
      return false;
    if (
      isOptativa &&
      (optativas.length === 0 ||
        optativas.some(
          (op) => !op.curso.trim() || !op.nome.trim() || !op.codigo.trim(),
        ))
    )
      return false;
    if (isOutro && (!tipoOutro.trim() || relato.trim().length < 20))
      return false;
    return true;
  }

  const podeEnviar =
    nome.trim().length >= 5 &&
    matricula.trim().length >= 3 &&
    anexosObrigatoriosOk &&
    camposTipoOk() &&
    aceite;

  // Motivos, em tópicos, que impedem o envio — exibidos no balão do botão.
  function motivosFaltantes(): string[] {
    const m: string[] = [];
    if (tipo === "") m.push("selecione o tipo de solicitação");
    if (!historicoOk) m.push("anexe o histórico atualizado (PDF)");
    if (pedeNegativa && !arquivoOk(negativa))
      m.push("anexe o print da negativa/erro do SIGAA");
    if (pedeMatricula && matriculaSel.length === 0)
      m.push("selecione a(s) disciplina(s) na(s) qual(is) deseja se matricular");
    if (pedeQuebra && quebraSel.length === 0)
      m.push("selecione a disciplina cujo pré-requisito deseja quebrar");
    if ((pedeQuebra || isExtrapolacao) && relato.trim().length < 20)
      m.push("escreva a justificativa (mínimo de 20 caracteres)");
    if (isOptativa && optativas.some((op) => !op.curso.trim()))
      m.push("selecione o curso que oferta cada disciplina optativa");
    if (isOptativa && optativas.some((op) => !op.nome.trim()))
      m.push("informe o nome completo de cada disciplina optativa");
    if (isOptativa && optativas.some((op) => !op.codigo.trim()))
      m.push("informe o código de cada disciplina optativa no SIGAA");
    if (isOutro && !tipoOutro.trim())
      m.push("descreva o tipo de solicitação");
    if (isOutro && relato.trim().length < 20)
      m.push("descreva a situação com mais detalhes (mínimo de 20 caracteres)");
    if (!aceite) m.push("aceite a declaração de veracidade");
    return m;
  }

  return (
    <form
      action={action}
      onSubmit={aoSubmeter}
      className="space-y-6 rounded-lg border border-ufsj-gray/30 bg-card p-4 shadow-sm sm:p-5"
    >
      {jaEnviadas.length > 0 && (
        <div className="rounded border border-sky-300 bg-sky-50 px-4 py-3 text-sm text-sky-900">
          <p>
            Você já enviou{" "}
            <strong>
              {jaEnviadas.length}{" "}
              {jaEnviadas.length === 1 ? "solicitação" : "solicitações"}
            </strong>{" "}
            neste semestre. Envie outra solicitação somente se for um{" "}
            <strong>novo pedido</strong>, ainda não solicitado.
          </p>
          <ul className="mt-2 space-y-1">
            {jaEnviadas.map((s) => (
              <li key={s.protocolo}>
                <span className="font-mono font-medium">{s.protocolo}</span> —{" "}
                {s.tipo === "outro"
                  ? `Outro: ${s.tipoOutro ?? ""}`
                  : ROTULO_TIPO[s.tipo]}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[2fr_1fr]">
        <div>
          <label htmlFor="nomeCompleto" className={labelClass}>
            Nome completo *
          </label>
          <input
            id="nomeCompleto"
            name="nomeCompleto"
            required
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            readOnly={discente !== null}
            aria-readonly={discente !== null}
            className={`mt-2 ${inputClass} ${discente ? lockedClass : ""}`}
          />
        </div>
        <div>
          <label htmlFor="matricula" className={labelClass}>
            Matrícula *
          </label>
          <input
            id="matricula"
            name="matricula"
            required
            value={matricula}
            onChange={(e) => setMatricula(e.target.value)}
            readOnly={discente !== null}
            aria-readonly={discente !== null}
            className={`mt-2 ${inputClass} ${discente ? lockedClass : ""}`}
          />
        </div>
      </div>
      {discente && (
        <p className="-mt-2 text-xs text-ufsj-gray">
          Nome e matrícula vêm da lista oficial do curso e não podem ser
          alterados. Se houver divergência, contate a coordenação
          (cemec@ufsj.edu.br).
        </p>
      )}
      <div>
        <label htmlFor="email" className={labelClass}>
          E-mail institucional *
        </label>
        <input
          id="email"
          name="email"
          readOnly
          aria-readonly
          value={email}
          className={`mt-2 ${inputClass} ${lockedClass}`}
        />
        <p className="mt-1 text-xs text-ufsj-gray">
          E-mail verificado no início. O parecer da coordenação será enviado para
          este endereço.
        </p>
      </div>

      <CampoArquivo
        name="historico"
        rotulo="Histórico atualizado"
        accept="application/pdf"
        required
        dica="Faça upload do PDF do seu histórico de graduação atualizado, obtido no SIGAA."
        onChange={setHistorico}
      />
      {/* O tipo aparece assim que o histórico (sempre obrigatório) é anexado —
          é ele que define se o print da negativa será exigido. */}
      {historicoOk && (
        <div>
          <label htmlFor="tipo" className={labelClass}>
            Tipo de solicitação *
          </label>
          <p className="text-xs text-ufsj-gray">
            Registre um formulário para cada tipo de solicitação.
          </p>
          <select
            id="tipo"
            name="tipo"
            required
            value={tipo}
            onChange={(e) => trocarTipo(e.target.value as TipoSolicitacao)}
            className={`mt-2 ${inputClass} ${tipo === "" ? "text-ufsj-gray" : ""}`}
          >
            <option value="" disabled>
              Selecione o tipo de solicitação…
            </option>
            {TIPOS.map((t) => (
              <option key={t} value={t}>
                {ROTULO_TIPO[t]}
              </option>
            ))}
          </select>
          {tipo !== "" && DESCRICAO_TIPO[tipo] && (
            <p className="mt-2 text-xs text-ufsj-gray">
              {comLinks(DESCRICAO_TIPO[tipo])}
            </p>
          )}
          {isOutro && (
            <div className="mt-3 rounded border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              Esta opção é <strong>exclusivamente</strong> para solicitações que
              não se encaixam nos outros tipos de solicitação disponíveis. Leia
              com calma as outras opções antes de optar pelo tipo “Outro”. Caso
              envie uma solicitação que se enquadraria nas opções anteriores, a
              solicitação pode ser negada ou pode haver solicitação para
              preencher novamente o formulário.
            </div>
          )}
        </div>
      )}

      {/* Fica fora do bloco com `key={tipo}` de propósito: trocar o tipo não
          pode descartar um print já anexado. */}
      {tipo !== "" && (
        <CampoArquivo
          name="negativaSigaa"
          rotulo="Print da negativa/erro da tentativa de inscrição no SIGAA"
          accept="application/pdf,image/png,image/jpeg"
          required={pedeNegativa}
          dica={
            pedeNegativa
              ? "Faça upload de um print da tela contendo o código de erro gerado no SIGAA na sua tentativa de inscrição regular que falhou."
              : "Neste tipo de solicitação o print não é exigido. Se houve uma tentativa de inscrição negada no SIGAA, anexe o print da tela com o código de erro — isso ajuda na análise."
          }
          onChange={setNegativa}
        />
      )}

      {/* Campos específicos + restante do formulário: só após escolher o tipo.
          A key força a remontagem (limpeza dos chips/inputs) ao trocar o tipo. */}
      {anexosObrigatoriosOk && tipo !== "" && (
        <div key={tipo} className="space-y-6">
          <div className="space-y-6 border-l-2 border-ufsj-red/30 pl-4">
            {pedeMatricula && (
              <div>
                <label className={labelClass}>
                  {isPrimeiroPeriodo
                    ? "Disciplina(s) de 1º período na(s) qual(is) deseja se matricular *"
                    : "Disciplina(s) na(s) qual(is) deseja se matricular *"}
                </label>
                <p className="text-xs text-ufsj-gray">
                  Escolha a(s) disciplina(s) que deseja solicitar inscrição.
                  Digite no campo para buscar e clique na disciplina desejada. É
                  possível escolher mais de uma.
                </p>
                <input
                  type="hidden"
                  name="disciplinasMatriculaSelecao"
                  value={JSON.stringify(matriculaSel)}
                />
                <div className="mt-2">
                  <ChipSelect
                    name="disciplinasMatricula"
                    options={
                      isPrimeiroPeriodo ? opcoesPrimeiroPeriodo : opcoesTodas
                    }
                    multiple
                    required
                    placeholder="Buscar disciplinas…"
                    className={chipBoxClass}
                    onChange={trocarMatricula}
                  />
                </div>
              </div>
            )}

            {isExtrapolacao && (
              <div>
                <label htmlFor="justificativa" className={labelClass}>
                  Justificativa *
                </label>
                <p className="text-xs text-ufsj-gray">
                  Escreva uma justificativa plausível e ponderada do porquê a sua
                  solicitação deveria ser aceita pela coordenação.
                </p>
                <textarea
                  id="justificativa"
                  name="relato"
                  required
                  rows={5}
                  maxLength={2000}
                  value={relato}
                  onChange={(e) => setRelato(e.target.value)}
                  className={`mt-2 ${inputClass}`}
                />
              </div>
            )}

            {pedeQuebra && (
              <div>
                {/* Valor enviado: pré-requisitos marcados, juntados por " e ". */}
                <input
                  type="hidden"
                  name="disciplinaQuebra"
                  value={quebraSel.join(" e ")}
                />
                <span className={labelClass}>
                  Disciplina(s) pré-requisito(s) que deseja quebrar *
                </span>
                <p className="text-xs text-ufsj-gray">
                  Selecione as disciplinas pré-requisito que deseja solicitar a
                  quebra.
                </p>
                {matriculaSel.length === 0 ? (
                  <p className="mt-2 text-sm text-ufsj-gray">
                    Selecione primeiro a(s) disciplina(s) na(s) qual(is) deseja se
                    matricular.
                  </p>
                ) : preReqOpcoes.length === 0 ? (
                  <p className="mt-2 text-sm text-ufsj-gray">
                    As disciplinas escolhidas não têm pré-requisitos registrados.
                  </p>
                ) : (
                  <div className="mt-2 space-y-1.5">
                    {preReqOpcoes.map((pr) => (
                      <label
                        key={pr}
                        className="flex items-start gap-2 text-sm"
                      >
                        <input
                          type="checkbox"
                          checked={quebraSel.includes(pr)}
                          onChange={() => alternarQuebra(pr)}
                          className="mt-0.5 accent-ufsj-red"
                        />
                        <span>{pr}</span>
                      </label>
                    ))}
                  </div>
                )}
                <div className="mt-4">
                  <label htmlFor="justificativa" className={labelClass}>
                    Justificativa *
                  </label>
                  <p className="text-xs text-ufsj-gray">
                    Escreva uma justificativa plausível e ponderada do porquê a
                    sua solicitação deveria ser aceita pela coordenação.
                  </p>
                  <textarea
                    id="justificativa"
                    name="relato"
                    required
                    rows={5}
                    maxLength={2000}
                    value={relato}
                    onChange={(e) => setRelato(e.target.value)}
                    className={`mt-2 ${inputClass}`}
                  />
                </div>
              </div>
            )}

            {isOptativa && (
              <div className="space-y-4">
                <input
                  type="hidden"
                  name="optativas"
                  value={JSON.stringify(
                    optativas.map(({ curso, nome, codigo }) => ({
                      curso,
                      nome,
                      codigo,
                    })),
                  )}
                />
                <div>
                  <label className={labelClass}>
                    Disciplina(s) optativa(s) de outro curso *
                  </label>
                  <p className="text-xs text-ufsj-gray">
                    Adicione uma linha para cada disciplina optativa que
                    deseja solicitar. É possível solicitar mais de uma.
                  </p>
                </div>
                {optativas.map((op, i) => (
                  <div
                    key={op.id}
                    className="space-y-3 rounded border border-ufsj-gray/30 p-3"
                  >
                    {optativas.length > 1 && (
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-ufsj-gray">
                          Disciplina optativa {i + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => removerOptativa(op.id)}
                          className="text-xs font-medium text-ufsj-red hover:underline"
                        >
                          Remover
                        </button>
                      </div>
                    )}
                    <div>
                      <label className={labelClass}>
                        Curso que oferta a disciplina *
                      </label>
                      <p className="text-xs text-ufsj-gray">
                        Digite para buscar e selecione o curso do CAP no qual
                        a disciplina optativa é ofertada.
                      </p>
                      <div className="mt-2">
                        <ChipSelect
                          name={`_optativaCurso${op.id}`}
                          options={cursosOptativas}
                          required
                          placeholder="Buscar curso…"
                          className={chipBoxClass}
                          onChange={(v) =>
                            atualizarOptativa(op.id, "curso", v[0] ?? "")
                          }
                        />
                      </div>
                    </div>
                    <div>
                      <label
                        htmlFor={`optativaNome${op.id}`}
                        className={labelClass}
                      >
                        Nome completo da disciplina optativa *
                      </label>
                      <input
                        id={`optativaNome${op.id}`}
                        required
                        value={op.nome}
                        onChange={(e) =>
                          atualizarOptativa(op.id, "nome", e.target.value)
                        }
                        placeholder="Ex.: Geometria Analítica e Álgebra Linear"
                        className={`mt-2 ${inputClass}`}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`optativaCodigo${op.id}`}
                        className={labelClass}
                      >
                        Código da disciplina no SIGAA *
                      </label>
                      <input
                        id={`optativaCodigo${op.id}`}
                        required
                        value={op.codigo}
                        onChange={(e) =>
                          atualizarOptativa(op.id, "codigo", e.target.value)
                        }
                        placeholder="Ex.: DCOMP123"
                        className={`mt-2 ${inputClass} max-w-xs`}
                      />
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={adicionarOptativa}
                  className="text-sm font-medium text-ufsj-red hover:underline"
                >
                  + Adicionar outra disciplina optativa
                </button>
              </div>
            )}

            {isOutro && (
              <>
                <div>
                  <label htmlFor="tipoOutro" className={labelClass}>
                    Descreva o tipo de solicitação *
                  </label>
                  <input
                    id="tipoOutro"
                    name="tipoOutro"
                    required
                    value={tipoOutro}
                    onChange={(e) => setTipoOutro(e.target.value)}
                    placeholder="Resumo em poucas palavras"
                    className={`mt-2 ${inputClass}`}
                  />
                </div>
                <div>
                  <label htmlFor="relato" className={labelClass}>
                    Relato detalhado da situação citando disciplinas envolvidas *
                  </label>
                  <textarea
                    id="relato"
                    name="relato"
                    required
                    rows={5}
                    value={relato}
                    onChange={(e) => setRelato(e.target.value)}
                    className={`mt-2 ${inputClass}`}
                  />
                </div>
                <div>
                  <label className={labelClass}>
                    Selecione a(s) disciplina(s) que deseja se matricular
                    (opcional)
                  </label>
                  <p className="text-xs text-ufsj-gray">
                    Caso tenha disciplina(s) que deseja se matricular do seu
                    curso, selecione-a(s) aqui. Caso deseje se matricular em
                    disciplina(s) de outro curso, escreva seu nome completo e
                    código SIGAA no campo “Relato detalhado”.
                  </p>
                  <input
                    type="hidden"
                    name="disciplinasMatriculaSelecao"
                    value={JSON.stringify(outroMatriculaSel)}
                  />
                  <div className="mt-2">
                    <ChipSelect
                      name="disciplinasMatricula"
                      options={opcoesTodas}
                      multiple
                      placeholder="Buscar disciplinas…"
                      className={chipBoxClass}
                      onChange={setOutroMatriculaSel}
                    />
                  </div>
                </div>
                <div>
                  <label className={labelClass}>
                    Selecione a(s) disciplina(s) que deseja se desmatricular
                    (opcional)
                  </label>
                  <p className="text-xs text-ufsj-gray">
                    Caso tenha disciplina(s) que deseja se desmatricular do seu
                    curso, selecione-a(s) aqui. Caso deseje se desmatricular em
                    disciplina(s) de outro curso, escreva seu nome completo e
                    código SIGAA no campo “Relato detalhado”.
                  </p>
                  <div className="mt-2">
                    <ChipSelect
                      name="disciplinasDesmatricula"
                      options={opcoesTodas}
                      multiple
                      placeholder="Buscar disciplinas…"
                      className={chipBoxClass}
                    />
                  </div>
                </div>
              </>
            )}
          </div>

          <CampoArquivo
            name="adicional"
            rotulo="Documento sobre sua justificativa"
            accept="application/pdf,image/png,image/jpeg"
            dica="PDF, PNG ou JPEG, até 10 MB. Anexe se entender necessário."
          />

          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              name="aceite"
              required
              checked={aceite}
              onChange={(e) => setAceite(e.target.checked)}
              className="mt-1 accent-ufsj-red"
            />
            <span>{DECLARACAO} *</span>
          </label>

          {(state && !state.ok && (
            <p className="text-center text-sm text-accent">{state.erro}</p>
          )) ||
            (erroArquivo && (
              <p className="text-center text-sm text-accent">{erroArquivo}</p>
            ))}

          {(() => {
            const motivos =
              !podeEnviar && !pending ? motivosFaltantes() : [];
            return (
              <div className="flex flex-col items-stretch gap-3 sm:items-center">
                {/* Wrapper recebe o hover: botão desativado não emite eventos de
                    mouse, então o balão precisa morar no elemento em volta. */}
                <div className="group relative w-full sm:w-auto">
                  <button
                    type="submit"
                    disabled={pending || !podeEnviar}
                    className={classesBotao({ tamanho: "lg", className: "w-full sm:w-auto" })}
                  >
                    {pending ? "Enviando…" : "Enviar solicitação"}
                  </button>
                  {/* Desktop: balão no hover (touch não tem hover). */}
                  {motivos.length > 0 && (
                    <div
                      role="tooltip"
                      className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 hidden w-72 max-w-[90vw] -translate-x-1/2 rounded-md border border-ufsj-gray/30 bg-card px-3 py-2 text-left text-xs text-ufsj-gray shadow-lg sm:group-hover:block"
                    >
                      <p className="mb-1 font-medium text-accent">
                        O formulário ainda não pode ser submetido pois:
                      </p>
                      <ul className="list-disc space-y-0.5 pl-4">
                        {motivos.map((motivo) => (
                          <li key={motivo}>{motivo}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
                {/* Mobile: sem hover, os motivos ficam visíveis abaixo do botão. */}
                {motivos.length > 0 && (
                  <div className="rounded-md border border-ufsj-gray/30 bg-card px-3 py-2 text-xs text-ufsj-gray sm:hidden">
                    <p className="mb-1 font-medium text-accent">
                      O formulário ainda não pode ser submetido pois:
                    </p>
                    <ul className="list-disc space-y-0.5 pl-4">
                      {motivos.map((motivo) => (
                        <li key={motivo}>{motivo}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}
    </form>
  );
}
