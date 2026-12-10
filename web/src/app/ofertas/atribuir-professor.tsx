"use client";

import { AtribuirOpcao } from "@/components/atribuir-opcao";
import { atribuirProfessor } from "./actions";

type ProfessorOpcao = { id: string; nome: string };

/**
 * Botão "+" que se expande num campo de busca de professores (ver
 * `AtribuirOpcao`): escolher um(a) docente o(a) atribui à oferta.
 */
export function AtribuirProfessor({
  disciplinaId,
  semestreId,
  ofertaId,
  professores,
  jaAtribuidos,
}: {
  disciplinaId: string;
  /** Oferta (turma) da linha; null quando ainda não há oferta. */
  ofertaId: string | null;
  /** Semestre exibido na página (a oferta é disciplina × semestre). */
  semestreId: string;
  professores: ProfessorOpcao[];
  /** Ids já atribuídos à disciplina (não aparecem nas opções). */
  jaAtribuidos: string[];
}) {
  return (
    <AtribuirOpcao
      opcoes={professores}
      jaAtribuidos={jaAtribuidos}
      placeholder="Buscar professor…"
      rotuloBotao="Atribuir professor"
      onAtribuir={async (professorId) => {
        const dados = new FormData();
        dados.set("disciplinaId", disciplinaId);
        dados.set("semestreId", semestreId);
        if (ofertaId) dados.set("ofertaId", ofertaId);
        dados.set("professorId", professorId);
        await atribuirProfessor(dados);
      }}
    />
  );
}
