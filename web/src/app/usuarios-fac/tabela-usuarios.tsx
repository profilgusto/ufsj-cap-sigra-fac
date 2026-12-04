"use client";

import { useMemo, useState, useTransition } from "react";
import { BotaoOrdenacao, type Dir } from "@/components/ordenacao";
import { ModalConfirmacao } from "@/components/modal-confirmacao";
import { useToast } from "@/components/toast";
import { excluirUsuario, reenviarLinkSenha } from "./actions";
import { type CursoOpcao, LinhaUsuario, type Usuario } from "./linha-usuario";
import {
  useApagarUsuarios,
  useEdicaoUsuarios,
  useEnviarLinkUsuarios,
} from "./usuarios-cadastro";

type Campo = "nome" | "email" | "papel" | "curso" | "situacao";

/** Tabela de usuários com ordenação por qualquer coluna: clicar num título
 *  ordena de forma ascendente; clicar de novo no mesmo campo inverte o sentido. */
export function TabelaUsuarios({
  usuarios,
  cursos,
  meuId,
}: {
  usuarios: Usuario[];
  cursos: CursoOpcao[];
  meuId: string;
}) {
  const editando = useEdicaoUsuarios();
  const apagando = useApagarUsuarios();
  const [paraApagar, setParaApagar] = useState<Usuario | null>(null);
  const [erroExclusao, setErroExclusao] = useState<string | null>(null);
  const [apagandoAgora, iniciarExclusao] = useTransition();
  // Sair do modo "Apagar" fecha o modal pendente.
  const alvoModal = apagando ? paraApagar : null;

  const enviando = useEnviarLinkUsuarios();
  const [paraEnviar, setParaEnviar] = useState<Usuario | null>(null);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);
  const [enviandoAgora, iniciarEnvio] = useTransition();
  // Sair do modo "Enviar link de senha" fecha o modal pendente.
  const alvoEnvio = enviando ? paraEnviar : null;
  const { notificar, toast } = useToast();

  const [campo, setCampo] = useState<Campo>("nome");
  const [dir, setDir] = useState<Dir>("asc");

  function ordenarPor(c: Campo) {
    if (c === campo) {
      setDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setCampo(c);
      setDir("asc");
    }
  }

  const nomeCurso = useMemo(() => {
    const mapa = new Map(cursos.map((c) => [c.id, c.nome]));
    return (id: string | null) => (id ? (mapa.get(id) ?? "") : "");
  }, [cursos]);

  const ordenados = useMemo(() => {
    const sinal = dir === "asc" ? 1 : -1;
    const cmp = (a: string, b: string) => a.localeCompare(b, "pt-BR");
    return [...usuarios].sort((a, b) => {
      switch (campo) {
        case "email":
          return sinal * cmp(a.email, b.email);
        case "papel":
          return sinal * cmp(a.papel, b.papel);
        case "curso":
          return sinal * cmp(nomeCurso(a.cursoId), nomeCurso(b.cursoId));
        case "situacao":
          return (
            sinal *
            cmp(
              a.ativo ? "ativo" : "desativado",
              b.ativo ? "ativo" : "desativado",
            )
          );
        default:
          return sinal * cmp(a.nome, b.nome);
      }
    });
  }, [usuarios, campo, dir, nomeCurso]);

  return (
    // Na edição de campos, o overflow é liberado para os botões "Salvar" /
    // "Descartar" não serem cortados.
    <div
      className={`${editando ? "" : "overflow-x-auto"} rounded-lg border border-ufsj-gray/30 bg-card shadow-sm`}
    >
      <table className="tabela-cards w-full text-sm">
        <thead>
          <tr className="border-b border-ufsj-gray/20 text-left text-xs uppercase tracking-wide text-ufsj-gray">
            <th className="px-4 py-3 font-semibold">
              <BotaoOrdenacao
                ativo={campo === "nome"}
                dir={dir}
                onClick={() => ordenarPor("nome")}
              >
                Nome
              </BotaoOrdenacao>
            </th>
            <th className="px-4 py-3 font-semibold">
              <BotaoOrdenacao
                ativo={campo === "email"}
                dir={dir}
                onClick={() => ordenarPor("email")}
              >
                E-mail
              </BotaoOrdenacao>
            </th>
            <th className="px-4 py-3 font-semibold">
              <BotaoOrdenacao
                ativo={campo === "papel"}
                dir={dir}
                onClick={() => ordenarPor("papel")}
              >
                Papel
              </BotaoOrdenacao>
            </th>
            <th className="px-4 py-3 font-semibold">
              <BotaoOrdenacao
                ativo={campo === "curso"}
                dir={dir}
                onClick={() => ordenarPor("curso")}
              >
                Curso
              </BotaoOrdenacao>
            </th>
            <th className="px-4 py-3 font-semibold">
              <BotaoOrdenacao
                ativo={campo === "situacao"}
                dir={dir}
                onClick={() => ordenarPor("situacao")}
              >
                Situação
              </BotaoOrdenacao>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ufsj-gray/15">
          {ordenados.map((u) => (
            <LinhaUsuario
              key={u.id}
              usuario={u}
              cursos={cursos}
              souEu={u.id === meuId}
              nomeCurso={nomeCurso(u.cursoId)}
              onApagar={(alvo) => {
                setErroExclusao(null);
                setParaApagar(alvo);
              }}
              onEnviarLink={(alvo) => {
                setErroEnvio(null);
                setParaEnviar(alvo);
              }}
            />
          ))}
          {usuarios.length === 0 && (
            <tr>
              <td colSpan={5} className="px-4 py-6 text-center text-ufsj-gray">
                Nenhum usuário cadastrado.
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {alvoModal && (
        <ModalConfirmacao
          titulo={`Deseja mesmo deletar o registro de ${alvoModal.nome}?`}
          rotuloConfirmar={apagandoAgora ? "Deletando…" : "Deletar"}
          onCancelar={() => setParaApagar(null)}
          onConfirmar={() => {
            if (apagandoAgora) return;
            iniciarExclusao(async () => {
              const r = await excluirUsuario(alvoModal.id);
              if (r?.error) setErroExclusao(r.error);
              else setParaApagar(null);
            });
          }}
        >
          Esta ação não pode ser desfeita: a conta ({alvoModal.email}) será
          excluída definitivamente.
          {erroExclusao && (
            <span className="mt-2 block text-accent">{erroExclusao}</span>
          )}
        </ModalConfirmacao>
      )}
      {alvoEnvio && (
        <ModalConfirmacao
          titulo={`Deseja mesmo enviar um link de redefinição de senha para ${alvoEnvio.nome}?`}
          rotuloConfirmar={enviandoAgora ? "Enviando…" : "Enviar"}
          tomConfirmar="confirmar"
          onCancelar={() => setParaEnviar(null)}
          onConfirmar={() => {
            if (enviandoAgora) return;
            iniciarEnvio(async () => {
              const r = await reenviarLinkSenha(alvoEnvio.id);
              if (r?.error) setErroEnvio(r.error);
              else {
                setParaEnviar(null);
                notificar(r?.ok ?? "Link enviado.", "sucesso");
              }
            });
          }}
        >
          O link será enviado para {alvoEnvio.email} e é válido por 24 horas.
          {erroEnvio && (
            <span className="mt-2 block text-accent">{erroEnvio}</span>
          )}
        </ModalConfirmacao>
      )}
      {toast}
    </div>
  );
}
