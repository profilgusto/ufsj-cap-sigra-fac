"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import type { CursoOpcao } from "./linha-usuario";
import { UsuarioForm } from "./usuario-form";
import { classesBotao } from "@/components/botao";

const CadastroContext = createContext<{
  aberto: boolean;
  alternar: () => void;
} | null>(null);

function useCadastro() {
  const ctx = useContext(CadastroContext);
  if (!ctx) throw new Error("useCadastro fora de CadastroProvider");
  return ctx;
}

/** Mantém o estado de visibilidade do formulário de cadastro compartilhado
 * entre o botão da topbar e o formulário, exibido logo abaixo dela. */
export function CadastroUsuarioProvider({ children }: { children: ReactNode }) {
  const [aberto, setAberto] = useState(false);
  return (
    <CadastroContext.Provider value={{ aberto, alternar: () => setAberto((v) => !v) }}>
      {children}
    </CadastroContext.Provider>
  );
}

/** Botão "Cadastrar usuário" / "Fechar" da topbar. */
export function BotaoCadastrarUsuario() {
  const { aberto, alternar } = useCadastro();
  return (
    <button
      type="button"
      onClick={alternar}
      aria-expanded={aberto}
      className={classesBotao({ tom: "claro", tamanho: "md", className: "shrink-0" })}
    >
      {aberto ? "Fechar" : "Cadastrar usuário"}
    </button>
  );
}

/** Formulário de cadastro, revelado pelo botão da topbar. */
export function FormularioCadastroUsuario({ cursos }: { cursos: CursoOpcao[] }) {
  const { aberto } = useCadastro();
  if (!aberto) return null;
  return (
    <div className="mx-auto max-w-6xl px-6 pt-8">
      <UsuarioForm cursos={cursos} />
    </div>
  );
}
