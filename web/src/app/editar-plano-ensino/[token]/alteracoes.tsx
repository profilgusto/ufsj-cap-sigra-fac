"use client";

import { createContext, useContext, useState } from "react";

/**
 * "Há edições ainda não salvas em rascunho?" — sinalizado pelo editor e
 * consumido pelo seletor de disciplinas, que só então pede confirmação antes
 * de sair. Os dois vivem em ramos diferentes da página (o seletor fica acima
 * da ementa, o editor abaixo), daí o contexto.
 */
type Alteracoes = {
  sujo: boolean;
  marcarSujo: (sujo: boolean) => void;
};

const AlteracoesContext = createContext<Alteracoes>({
  sujo: false,
  marcarSujo: () => {},
});

export function ProvedorAlteracoes({ children }: { children: React.ReactNode }) {
  const [sujo, marcarSujo] = useState(false);
  return (
    <AlteracoesContext value={{ sujo, marcarSujo }}>{children}</AlteracoesContext>
  );
}

export function useAlteracoes() {
  return useContext(AlteracoesContext);
}
