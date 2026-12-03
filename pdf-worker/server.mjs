/**
 * PDF worker — renderiza HTML em PDF A4 via Chromium headless (Playwright).
 *
 * Endpoints:
 *   GET  /health          → { ok: true }
 *   POST /render          → body { html: string } → application/pdf
 */
import http from "node:http";
import { chromium } from "playwright";

const PORT = Number(process.env.PORT ?? 4000);

/** Browser único e persistente; contexts são baratos, launch não é. */
let browserPromise = null;
async function getBrowser() {
  if (!browserPromise) {
    browserPromise = chromium.launch({ args: ["--no-sandbox"] });
  }
  return browserPromise;
}

async function renderPdf(html, { footer = false } = {}) {
  const browser = await getBrowser();
  // O HTML é gerado pela app a partir de dados já escapados/sanitizados; mesmo
  // assim o navegador é tratado como não confiável (defesa em profundidade):
  // sem JavaScript e sem nenhuma requisição de rede — só `data:`/`about:`.
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    await context.route("**/*", (route) => {
      const url = route.request().url();
      return url.startsWith("data:") || url.startsWith("about:")
        ? route.continue()
        : route.abort();
    });
    const page = await context.newPage();
    await page.setContent(html, { waitUntil: "load" });
    return await page.pdf({
      format: "A4",
      printBackground: true,
      margin: { top: "15mm", bottom: "15mm", left: "15mm", right: "15mm" },
      ...(footer && {
        displayHeaderFooter: true,
        headerTemplate: "<span></span>",
        footerTemplate:
          '<div style="width:100%;text-align:right;padding-right:15mm;' +
          'font-size:9px;font-family:Helvetica,Arial,sans-serif;color:#373435;">' +
          'Pág. <b><span class="pageNumber"></span></b> de ' +
          '<b><span class="totalPages"></span></b></div>',
      }),
    });
  } finally {
    await context.close();
  }
}

function readBody(req, limit = 5 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error("payload too large"));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === "GET" && req.url === "/health") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
      return;
    }
    if (req.method === "POST" && req.url === "/render") {
      const body = JSON.parse(await readBody(req));
      if (typeof body.html !== "string" || body.html.length === 0) {
        res.writeHead(400, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "campo 'html' obrigatório" }));
        return;
      }
      const pdf = await renderPdf(body.html, { footer: body.footer === true });
      res.writeHead(200, { "content-type": "application/pdf" });
      res.end(pdf);
      return;
    }
    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "not found" }));
  } catch (e) {
    console.error(e);
    res.writeHead(500, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: String(e?.message ?? e) }));
  }
});

server.listen(PORT, () => {
  console.log(`pdf-worker listening on :${PORT}`);
});

process.on("SIGTERM", async () => {
  if (browserPromise) (await browserPromise).close().catch(() => {});
  server.close(() => process.exit(0));
});
