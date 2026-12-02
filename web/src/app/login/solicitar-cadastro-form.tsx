"use client";

import { useEffect, useState, useTransition } from "react";
import {
  enviarCodigoSolicitacaoCadastro,
  enviarSolicitacaoCadastro,
  listarCursosCadastro,
  validarCodigoSolicitacaoCadastro,
} from "./cadastro-actions";
import { classesBotao } from "@/components/botao";

const inputClass =
  "w-full rounded border border-ufsj-gray/40 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-ufsj-red/40 disabled:cursor-not-allowed disabled:bg-ufsj-gray/10 disabled:text-ufsj-gray";
const buttonClass = classesBotao({ tamanho: "lg", className: "w-full" });

type Etapa = "email" | "codigo" | "dados";

/**
 * Pedido de cadastro no FAC, em etapas dentro do mesmo cartão do login:
 * email → código enviado por email → dados (nome, tipo de conta, curso).
 * Ao concluir, mostra um modal informativo com fundo desfocado.
 */
export function SolicitarCadastroForm({
  onVoltar,
  onConcluir,
}: {
  onVoltar: () => void;
  /** Chamado ao fechar o modal de sucesso. */
  onConcluir: () => void;
}) {
  const [etapa, setEtapa] = useState<Etapa>("email");
  const [email, setEmail] = useState("");
  const [codigo, setCodigo] = useState("");
  const [nome, setNome] = useState("");
  const [tipo, setTipo] = useState<"sigra" | "coordenacao" | "colegiado">("sigra");
  const [cursoId, setCursoId] = useState("");
  const [cursos, setCursos] = useState<{ id: string; nome: string }[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [enviado, setEnviado] = useState(false);
  const [pendente, iniciar] = useTransition();

  useEffect(() => {
    let ativo = true;
    listarCursosCadastro()
      .then((c) => ativo && setCursos(c))
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, []);

  function enviarCodigo() {
    setErro(null);
    iniciar(async () => {
      const r = await enviarCodigoSolicitacaoCadastro(email);
      if (r.error) setErro(r.error);
      else setEtapa("codigo");
    });
  }

  function validarCodigo() {
    setErro(null);
    iniciar(async () => {
      const r = await validarCodigoSolicitacaoCadastro(email, codigo);
      if (r.error) setErro(r.error);
      else setEtapa("dados");
    });
  }

  function enviarDados() {
    setErro(null);
    iniciar(async () => {
      const r = await enviarSolicitacaoCadastro({
        email,
        codigo,
        nome,
        tipo,
        cursoId: tipo === "sigra" ? null : cursoId,
      });
      if (r.error) setErro(r.error);
      else setEnviado(true);
    });
  }

  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (etapa === "email") enviarCodigo();
          else if (etapa === "codigo") validarCodigo();
          else enviarDados();
        }}
        className="rounded-lg border border-ufsj-gray/30 bg-card p-5 shadow-sm"
      >
        <h2 className="mb-4 text-base font-bold">Solicitar cadastro no FAC</h2>

        <label htmlFor="cad-email" className="block text-sm font-medium">
          Email
        </label>
        <input
          id="cad-email"
          type="email"
          required
          autoFocus
          disabled={etapa !== "email" || pendente}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="seu-email@ufsj.edu.br"
          className={`${inputClass} mt-2`}
        />
        {etapa === "email" && (
          <>
            <p className="mt-1 text-xs text-ufsj-gray">
              Informe um email válido, de preferência @ufsj.edu.br ou
              @aluno.ufsj.edu.br.
            </p>
            <button type="submit" disabled={pendente} className={`${buttonClass} mt-4`}>
              {pendente ? "Enviando…" : "Enviar código de validação"}
            </button>
          </>
        )}

        {etapa === "codigo" && (
          <>
            <p className="mt-3 text-xs text-ufsj-gray">
              Enviamos um código de 6 dígitos para o email informado (expira em
              15 minutos).
            </p>
            <label htmlFor="cad-codigo" className="mt-3 block text-sm font-medium">
              Código de validação
            </label>
            <input
              id="cad-codigo"
              required
              autoFocus
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              autoComplete="one-time-code"
              placeholder="000000"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
              disabled={pendente}
              className={`${inputClass} mt-2 font-mono tracking-[0.3em]`}
            />
            <button type="submit" disabled={pendente} className={`${buttonClass} mt-4`}>
              {pendente ? "Validando…" : "Validar código"}
            </button>
            <p className="mt-3 text-center text-xs">
              <button
                type="button"
                disabled={pendente}
                onClick={enviarCodigo}
                className="text-ufsj-red underline hover:opacity-80 disabled:opacity-50"
              >
                Reenviar código
              </button>
            </p>
          </>
        )}

        {etapa === "dados" && (
          <>
            <label htmlFor="cad-nome" className="mt-4 block text-sm font-medium">
              Nome
            </label>
            <input
              id="cad-nome"
              required
              autoFocus
              autoComplete="name"
              minLength={3}
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              className={`${inputClass} mt-2`}
            />
            <label htmlFor="cad-tipo" className="mt-4 block text-sm font-medium">
              Tipo conta
            </label>
            <select
              id="cad-tipo"
              value={tipo}
              onChange={(e) => setTipo(e.target.value as "sigra" | "coordenacao" | "colegiado")}
              className={`${inputClass} mt-2`}
            >
              <option value="sigra">SIGRA</option>
              <option value="coordenacao">Coordenação</option>
              <option value="colegiado">Colegiado</option>
            </select>
            {tipo !== "sigra" && (
              <>
                <label htmlFor="cad-curso" className="mt-4 block text-sm font-medium">
                  Curso
                </label>
                <select
                  id="cad-curso"
                  required
                  value={cursoId}
                  onChange={(e) => setCursoId(e.target.value)}
                  className={`${inputClass} mt-2`}
                >
                  <option value="">Selecione o curso…</option>
                  {cursos.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </>
            )}
            <button type="submit" disabled={pendente} className={`${buttonClass} mt-5`}>
              {pendente ? "Enviando…" : "Enviar dados"}
            </button>
          </>
        )}

        {erro && <p className="mt-3 text-sm text-accent">{erro}</p>}

        <p className="mt-4 text-center text-sm">
          <button
            type="button"
            onClick={onVoltar}
            className="text-ufsj-red underline hover:opacity-80"
          >
            Voltar ao login
          </button>
        </p>
      </form>

      {enviado && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-ufsj-gray/40 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-lg border border-ufsj-gray/30 bg-card p-6 text-ink shadow-xl"
          >
            <h3 className="text-lg font-bold text-accent">
              Solicitação enviada
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-ink/80">
              Sua solicitação de cadastro no FAC foi enviada com sucesso e será
              analisada pela equipe o mais breve possível.
            </p>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                autoFocus
                onClick={onConcluir}
                className={classesBotao({ tamanho: "md" })}
              >
                Ok
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
