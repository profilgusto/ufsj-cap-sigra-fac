/**
 * Verificação antivírus dos anexos via ClamAV (daemon `clamd`), falando o
 * protocolo INSTREAM direto por TCP — sem dependências extras. É OPCIONAL:
 *
 * - `ANTIVIRUS_ENABLED=true`  liga a verificação (requer o serviço `clamav`).
 * - `ANTIVIRUS_REQUIRED=true` (opcional) faz o envio FALHAR quando o scanner
 *   está indisponível; por padrão, se o scanner cair, o upload é permitido e
 *   registra-se um aviso (fail-open) para não travar o formulário.
 * - `CLAMAV_HOST` / `CLAMAV_PORT` apontam o daemon (padrão: clamav:3310).
 *
 * Com tudo desligado (padrão em dev), `escanearVirus` apenas ignora e segue.
 */
import net from "node:net";

const ENABLED = process.env.ANTIVIRUS_ENABLED === "true";
const REQUIRED = process.env.ANTIVIRUS_REQUIRED === "true";
const HOST = process.env.CLAMAV_HOST ?? "clamav";
const PORT = Number(process.env.CLAMAV_PORT ?? 3310);
const TIMEOUT_MS = 30_000;
const CHUNK = 64 * 1024;

export type ResultadoScan =
  | { ok: true; pulado?: boolean }
  | { ok: false; motivo: string };

type Veredito = { infectado: boolean; assinatura?: string };

/** Envia os bytes ao clamd (INSTREAM) e devolve o veredito. */
function instream(dados: Uint8Array): Promise<Veredito> {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: HOST, port: PORT });
    let resposta = "";
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error("timeout do clamd"));
    }, TIMEOUT_MS);

    socket.on("connect", () => {
      socket.write("zINSTREAM\0");
      for (let i = 0; i < dados.length; i += CHUNK) {
        const pedaco = dados.subarray(i, i + CHUNK);
        const tamanho = Buffer.alloc(4);
        tamanho.writeUInt32BE(pedaco.length, 0);
        socket.write(tamanho);
        socket.write(pedaco);
      }
      socket.write(Buffer.alloc(4)); // terminador: chunk de tamanho zero
    });
    socket.on("data", (d) => {
      resposta += d.toString("utf8");
    });
    socket.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    socket.on("end", () => {
      clearTimeout(timer);
      // Ex.: "stream: OK\0" ou "stream: Eicar-Test-Signature FOUND\0"
      const limpo = resposta.replace(/\0/g, "").trim();
      if (/\bOK$/.test(limpo)) return resolve({ infectado: false });
      const m = limpo.match(/stream:\s*(.+?)\s+FOUND/i);
      resolve({ infectado: true, assinatura: m?.[1] ?? "assinatura desconhecida" });
    });
  });
}

export async function escanearVirus(dados: Uint8Array): Promise<ResultadoScan> {
  if (!ENABLED) return { ok: true, pulado: true };
  try {
    const veredito = await instream(dados);
    if (veredito.infectado)
      return {
        ok: false,
        motivo: `o arquivo foi bloqueado pelo antivírus (${veredito.assinatura}).`,
      };
    return { ok: true };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (REQUIRED)
      return {
        ok: false,
        motivo:
          "não foi possível verificar o arquivo com o antivírus no momento. Tente novamente em instantes.",
      };
    console.warn(
      `[antivirus] scanner indisponível (${msg}); upload permitido sem verificação.`,
    );
    return { ok: true, pulado: true };
  }
}
