import {
  podeUsarFerramentas,
  podeVerAlunos,
  temPapel,
  type UsuarioSessao,
} from "@/lib/auth";

export type ItemNavegacao = { href: string; rotulo: string };
export type GrupoNavegacao = {
  id: string;
  titulo: string;
  itens: ItemNavegacao[];
};

/**
 * Atalhos internos do FAC agrupados por assunto, respeitando o papel do
 * usuário (mesmas regras do cartão de funcionalidades e do menu). Usado pelo
 * rodapé da área logada e pelo menu de navegação do celular.
 */
export function gruposNavegacao(usuario: UsuarioSessao): GrupoNavegacao[] {
  const ferramentas = podeUsarFerramentas(usuario);
  const admin = temPapel(usuario.papel, "admin");
  const sigra = temPapel(usuario.papel, "sigra");

  const curriculo: ItemNavegacao[] = [
    { href: "/disciplinas", rotulo: "Disciplinas" },
    { href: "/disciplinas?visao=mapa", rotulo: "Mapa curricular" },
    {
      href: "/disciplinas?visao=equivalencias",
      rotulo: "Equivalências entre PPCs",
    },
    { href: "/professores", rotulo: "Professores" },
  ];
  const semestre: ItemNavegacao[] = [
    { href: "/ofertas", rotulo: "Ofertas do Semestre" },
    ...(ferramentas
      ? [{ href: "/planos-ensino", rotulo: "Planos de Ensino" }]
      : usuario.papel === "colegiado"
        ? [
            {
              href: "/revisar-planos-ensino",
              rotulo: "Analisar Planos de Ensino",
            },
          ]
        : []),
  ];
  const discentes: ItemNavegacao[] = [
    ...(podeVerAlunos(usuario) ? [{ href: "/alunos", rotulo: "Alunos" }] : []),
    ...(ferramentas
      ? [{ href: "/inscricoes-periodicas", rotulo: "Inscrição Periódica" }]
      : []),
  ];
  const administracao: ItemNavegacao[] = [
    ...(admin
      ? [
          { href: "/atividade", rotulo: "Log de Atividades" },
          { href: "/usuarios-fac", rotulo: "Usuários do FAC" },
        ]
      : []),
    ...(sigra ? [{ href: "/graduacao", rotulo: "Gerenciar graduação" }] : []),
  ];

  return [
    { id: "curriculo", titulo: "Currículo", itens: curriculo },
    { id: "semestre", titulo: "Semestre letivo", itens: semestre },
    { id: "discentes", titulo: "Discentes", itens: discentes },
    { id: "administracao", titulo: "Administração", itens: administracao },
  ].filter((g) => g.itens.length > 0);
}
