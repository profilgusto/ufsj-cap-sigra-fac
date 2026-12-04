import type { NextConfig } from "next";

const dev = process.env.NODE_ENV !== "production";

/**
 * CSP. O Next injeta scripts inline (hidratação, tema inicial), então
 * `script-src` mantém 'unsafe-inline' (sem nonces); o restante é restritivo.
 * Dev precisa de 'unsafe-eval' (React Refresh) e de websocket (HMR).
 * PDFs/anexos são exibidos em <iframe> (blob: e /api/*, mesma origem).
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${dev ? " ws: wss:" : ""}`,
  "frame-src 'self' blob:",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const headersSeguranca = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Páginas com token na URL (links mágicos) não vazam o caminho para sites externos.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  // HSTS só em produção (a app fica atrás de TLS no reverse proxy).
  ...(dev
    ? []
    : [
        {
          key: "Strict-Transport-Security",
          value: "max-age=31536000; includeSubDomains",
        },
      ]),
];

const nextConfig: NextConfig = {
  // Só vale no `next dev` (ignorado no build de produção): sem isso, abrir o
  // app em dev pelo celular (IP da LAN, Tailscale ou túnel) recebe 403 nos
  // scripts do cliente — a página renderiza, mas não hidrata (botões mortos).
  // Cada `*` cobre um rótulo do hostname; `**` (só no início) cobre vários.
  allowedDevOrigins: [
    "192.168.*.*",
    "10.*.*.*",
    "172.*.*.*",
    "100.*.*.*", // Tailscale (CGNAT)
    "lenovair", // Tailscale MagicDNS (nome curto desta máquina)
    "**.ts.net", // Tailscale MagicDNS (nome completo)
    "**.local", // mDNS (ex.: meu-pc.local)
  ],
  // Não anuncia a tecnologia do servidor.
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: headersSeguranca }];
  },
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
