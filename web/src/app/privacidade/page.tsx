import Link from "next/link";
import { Topbar } from "@/components/topbar";

export const metadata = { title: "Aviso de Privacidade" };

/**
 * Contato do encarregado pelo tratamento de dados pessoais da UFSJ. Defina
 * `ENCARREGADO_LGPD_EMAIL` no ambiente; sem ele a página orienta o titular a
 * procurar o canal oficial da universidade, sem inventar endereço.
 */
function contatoEncarregado() {
  const email = process.env.ENCARREGADO_LGPD_EMAIL?.trim();
  if (!email) {
    return (
      <>
        o Encarregado pelo Tratamento de Dados Pessoais da UFSJ, pelos canais
        oficiais da universidade, ou a Ouvidoria da UFSJ (também acessível pela
        plataforma Fala.BR)
      </>
    );
  }
  return (
    <>
      o Encarregado pelo Tratamento de Dados Pessoais da UFSJ, em{" "}
      <a className="text-ufsj-red underline" href={`mailto:${email}`}>
        {email}
      </a>
    </>
  );
}

function Secao({
  titulo,
  children,
}: {
  titulo: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-8">
      <h2 className="mb-2 text-lg font-semibold">{titulo}</h2>
      <div className="space-y-3 text-sm leading-relaxed">{children}</div>
    </section>
  );
}

const LINHAS_DADOS: { quem: string; dados: string; finalidade: string }[] = [
  {
    quem: "Docentes",
    dados:
      "Nome, departamento e e-mail institucional; registros de envio, abertura e preenchimento do link de edição do plano de ensino.",
    finalidade:
      "Coleta, revisão e arquivamento dos planos de ensino dos componentes curriculares.",
  },
  {
    quem: "Usuários internos (coordenação, colegiado, SIGRA, administração)",
    dados:
      "Nome, e-mail, papel, curso vinculado, senha (armazenada apenas como hash) e registro das ações realizadas no sistema.",
    finalidade:
      "Autenticação, controle de acesso e trilha de auditoria das atividades.",
  },
  {
    quem: "Discentes com vínculo ativo (espelho do SIGAA)",
    dados: "Nome, matrícula, e-mail e período de ingresso.",
    finalidade:
      "Identificar o discente e validar o seu e-mail na inscrição periódica e nas solicitações de casos omissos.",
  },
  {
    quem: "Discentes que enviam solicitações de inscrição (casos omissos)",
    dados:
      "Nome completo, matrícula, e-mail, tipo e justificativa da solicitação, disciplinas envolvidas, histórico escolar e demais anexos enviados, e o parecer da coordenação. Pode haver informação sobre necessidades especiais, tratada como dado sensível.",
    finalidade:
      "Análise do pedido pela coordenação do curso e comunicação do resultado ao discente.",
  },
  {
    quem: "Quem usa o sistema (qualquer visitante)",
    dados:
      "Endereço IP e e-mail informado, para limitar tentativas de acesso; no envio de feedback, também o navegador (user-agent) e a página em que estava.",
    finalidade:
      "Segurança da informação (prevenção de abuso e força bruta) e suporte técnico.",
  },
];

export default function PrivacidadePage() {
  return (
    <main className="flex-1">
      <Topbar
        titulo="Aviso de Privacidade"
        subtitulo={null}
        sobretitulo="UFSJ — Campus Alto Paraopeba"
      />

      <div className="mx-auto max-w-3xl px-6 py-8">
        <p className="text-sm leading-relaxed">
          Este aviso explica como o <strong>FAC — Ferramentas de Apoio à
          Coordenação</strong> trata dados pessoais, em cumprimento à Lei Geral
          de Proteção de Dados Pessoais (Lei nº 13.709/2018 — LGPD), à Lei de
          Acesso à Informação (Lei nº 12.527/2011 — LAI) e às orientações do{" "}
          <em>
            Guia de Transparência e Proteção de Dados Pessoais no âmbito do
            Poder Executivo federal
          </em>{" "}
          (CGU/ANPD).
        </p>

        <Secao titulo="1. Quem é o controlador">
          <p>
            O controlador dos dados é a Universidade Federal de São João del-Rei
            (UFSJ), por meio do Campus Alto Paraopeba (CAP) e das coordenações
            dos cursos de graduação que utilizam o FAC. As decisões sobre o
            tratamento cabem à UFSJ, na pessoa jurídica de direito público que
            ela é.
          </p>
        </Secao>

        <Secao titulo="2. Quais dados tratamos e para quê">
          <div className="overflow-x-auto rounded-lg border border-ufsj-gray/30 bg-card">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-ufsj-gray/30">
                <tr>
                  <th className="px-3 py-2 font-semibold">Titular</th>
                  <th className="px-3 py-2 font-semibold">Dados</th>
                  <th className="px-3 py-2 font-semibold">Finalidade</th>
                </tr>
              </thead>
              <tbody>
                {LINHAS_DADOS.map((l) => (
                  <tr key={l.quem} className="border-b border-ufsj-gray/20 align-top last:border-0">
                    <td className="px-3 py-2 font-medium">{l.quem}</td>
                    <td className="px-3 py-2">{l.dados}</td>
                    <td className="px-3 py-2">{l.finalidade}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            Seguimos o princípio da necessidade: o FAC <strong>não coleta</strong>{" "}
            CPF, RG, data de nascimento, endereço residencial nem telefone
            pessoal. Pedimos que você <strong>não inclua dados de saúde ou
            outros dados sensíveis</strong> no texto livre das solicitações,
            salvo se indispensáveis ao pedido.
          </p>
        </Secao>

        <Secao titulo="3. Base legal">
          <p>
            O tratamento é feito pela UFSJ no exercício de suas competências
            legais e para a execução de políticas públicas de educação superior
            (LGPD, art. 7º, II e III, e art. 23), em especial a organização
            acadêmica dos cursos, a oferta de componentes curriculares e a
            análise das solicitações de matrícula. Eventuais dados sensíveis
            enviados por iniciativa do próprio titular para fundamentar um
            pedido são tratados com base no art. 11, II, &ldquo;b&rdquo;, da
            LGPD. Os registros de acesso e de segurança fundamentam-se no
            cumprimento de obrigação legal ou regulatória e na proteção do
            próprio sistema (art. 7º, II, e art. 46).
          </p>
        </Secao>

        <Secao titulo="4. Quem tem acesso">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              Coordenação e colegiado do curso: somente aos dados do próprio
              curso.
            </li>
            <li>SIGRA e administração do sistema: aos dados de todos os cursos.</li>
            <li>
              Docentes: apenas ao plano de ensino que lhes foi enviado, por link
              individual e com validade limitada.
            </li>
            <li>
              Os dados <strong>não são vendidos nem compartilhados</strong> com
              terceiros para fins comerciais. Podem ser fornecidos a órgãos
              públicos ou à Justiça quando houver obrigação legal ou ordem
              judicial.
            </li>
          </ul>
          <p>
            O portal público (página inicial) exibe apenas informações sobre
            disciplinas e currículos dos cursos; ele não exibe dados de
            discentes nem dados de contato de docentes.
          </p>
        </Secao>

        <Secao titulo="5. Onde ficam os dados e como os protegemos">
          <p>
            Os dados ficam em servidor da UFSJ, acessado por conexão cifrada
            (HTTPS). Adotamos medidas técnicas e administrativas de segurança,
            entre elas: senhas armazenadas com hash, sessão com cookie seguro,
            controle de acesso por papel verificado no servidor, limite de
            tentativas de acesso, validação de e-mail por código de uso
            único, armazenamento de anexos em área restrita e cópias de
            segurança (backup) com acesso controlado.
          </p>
        </Secao>

        <Secao titulo="6. Por quanto tempo guardamos">
          <p>
            Os dados são mantidos pelo tempo necessário à finalidade para a qual
            foram coletados e ao cumprimento de obrigações legais de arquivo da
            Administração Pública. Códigos de verificação por e-mail e
            registros de tentativas de acesso são de curta duração. O espelho
            de discentes acompanha o vínculo ativo no SIGAA: quem deixa a lista
            é removido na sincronização seguinte. Planos de ensino assinados são
            arquivados como documentos acadêmicos. Solicitações de inscrição e
            seus anexos podem ser eliminados quando deixarem de ser necessários,
            ou a seu pedido, nos termos do item 7.
          </p>
        </Secao>

        <Secao titulo="7. Seus direitos">
          <p>
            Nos termos do art. 18 da LGPD, você pode solicitar: confirmação da
            existência de tratamento; acesso aos seus dados; correção de dados
            incompletos, inexatos ou desatualizados; anonimização, bloqueio ou
            eliminação de dados desnecessários ou excessivos; informação sobre
            com quem os dados foram compartilhados; e revisão de decisões
            tomadas com base em tratamento automatizado. O FAC não toma decisões
            exclusivamente automatizadas: o parecer das solicitações é sempre
            da coordenação.
          </p>
          <p>
            Para exercer esses direitos, procure{" "}
            {contatoEncarregado()}. Alguns dados não podem ser eliminados
            enquanto houver obrigação legal de guarda; nesses casos você será
            informado do motivo. Se entender que seus direitos não foram
            atendidos, você também pode recorrer à Autoridade Nacional de
            Proteção de Dados (ANPD).
          </p>
        </Secao>

        <Secao titulo="8. Transparência e acesso à informação">
          <p>
            A UFSJ é regida pela LAI. Informações pessoais relativas à
            intimidade, vida privada, honra e imagem têm acesso restrito a
            terceiros (LAI, art. 31). Dados de agentes públicos ligados ao
            exercício da função, como nome, cargo e e-mail institucional, são,
            em regra, de interesse público e podem ser divulgados. Pedidos de
            acesso à informação devem ser feitos pelos canais oficiais da UFSJ
            (Serviço de Informação ao Cidadão / Fala.BR).
          </p>
        </Secao>

        <Secao titulo="9. Cookies e armazenamento no navegador">
          <p>
            O FAC usa apenas o cookie de sessão (necessário para manter você
            conectado) e a preferência de tema claro/escuro no armazenamento
            local do navegador. Não usamos cookies de publicidade nem de
            rastreamento de terceiros.
          </p>
        </Secao>

        <Secao titulo="10. Atualizações deste aviso">
          <p>
            Este aviso pode ser atualizado para refletir mudanças no sistema ou
            na legislação. Última revisão: dezembro de 2026.
          </p>
        </Secao>

        <p className="mt-8 text-sm">
          <Link href="/" className="text-ufsj-red underline hover:opacity-80">
            ← Voltar ao início
          </Link>
        </p>
      </div>
    </main>
  );
}
