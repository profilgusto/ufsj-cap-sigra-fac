/**
 * Uma seção de conteúdo submetido pelo docente, renderizada como HTML
 * sanitizado. Compartilhada pelo modal de revisão (conteúdo corrente) e pelo
 * histórico do plano (conteúdo de cada submissão anterior).
 */
export function Secao({ titulo, html }: { titulo: string; html: string }) {
  const vazio = html.replace(/<[^>]*>/g, "").trim().length === 0;
  return (
    <section>
      <h3 className="mb-1 border-b border-ufsj-gray/30 pb-1 text-sm font-bold uppercase text-ufsj-gray">
        {titulo}
      </h3>
      {vazio ? (
        <p className="py-1 text-sm italic text-ufsj-gray/70">Não preenchido.</p>
      ) : (
        <div
          className="editor-rico text-sm leading-relaxed [&_ol]:ml-5 [&_ol]:list-decimal [&_table]:my-2 [&_table]:border-collapse [&_td]:border [&_td]:border-ufsj-gray/40 [&_td]:p-1 [&_th]:border [&_th]:border-ufsj-gray/40 [&_th]:p-1 [&_ul]:ml-5 [&_ul]:list-disc"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      )}
    </section>
  );
}
