import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Necessário para a imagem de produção enxuta (web/Dockerfile, estágio prod)
  output: "standalone",
  // Em produção a app é servida sob um sub-path (ex.: dominio/fac).
  // Fixado no build; referências manuais usam lib/base-path.ts.
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || undefined,
  // Fora do bundle do servidor: o pdfjs resolve o próprio worker em runtime
  // (extração da lista de alunos), o que quebra quando empacotado.
  serverExternalPackages: ["pdfjs-dist"],
  // Dependências que o pdfjs carrega por `import`/`require` dinâmico e que o
  // file-tracing do `output: standalone` não enxerga — sem elas, abrir qualquer
  // PDF no server (validação do histórico no submit, importação da lista do
  // SIGAA) falha e o erro chega ao usuário como "PDF inválido ou corrompido":
  //   - `@napi-rs/canvas`: fornece DOMMatrix/Path2D no Node (variante musl da
  //     imagem alpine); sem ele, "DOMMatrix is not defined".
  //   - `pdf.worker.mjs` (+ o package.json do pdfjs, para a resolução do
  //     pacote): o `getDocument` sobe um fake worker importando esse arquivo em
  //     runtime; sem ele, "Setting up fake worker failed".
  outputFileTracingIncludes: {
    "/*": [
      "./node_modules/@napi-rs/**/*",
      "./node_modules/pdfjs-dist/package.json",
      "./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs",
    ],
  },
  experimental: {
    serverActions: {
      // Uploads do formulário de solicitações: 3 anexos × 10 MB + overhead
      bodySizeLimit: "35mb",
    },
  },
};

export default nextConfig;
