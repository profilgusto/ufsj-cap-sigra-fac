import { sql } from "drizzle-orm";
import { HeadBucketCommand } from "@aws-sdk/client-s3";
import { db } from "@/db";
import { s3, S3_BUCKET } from "@/lib/s3";

export const dynamic = "force-dynamic";

async function checkDb(): Promise<string | null> {
  try {
    await db.execute(sql`select 1`);
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

async function checkStorage(): Promise<string | null> {
  try {
    await s3.send(new HeadBucketCommand({ Bucket: S3_BUCKET }));
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

async function checkPdfWorker(): Promise<string | null> {
  try {
    const url = process.env.PDF_WORKER_URL ?? "http://localhost:4000";
    const res = await fetch(`${url}/health`, { cache: "no-store" });
    if (!res.ok) return `HTTP ${res.status}`;
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

function StatusRow({ name, error }: { name: string; error: string | null }) {
  return (
    <li className="flex items-center justify-between border-b border-ufsj-gray/20 py-3 last:border-b-0">
      <span className="font-medium">{name}</span>
      {error === null ? (
        <span className="rounded-full bg-green-100 px-3 py-1 text-sm font-medium text-green-800">
          OK
        </span>
      ) : (
        <span
          className="rounded-full bg-ufsj-red/10 px-3 py-1 text-sm font-medium text-accent"
          title={error}
        >
          indisponível
        </span>
      )}
    </li>
  );
}

export async function HealthCard() {
  const [dbErr, storageErr, pdfErr] = await Promise.all([
    checkDb(),
    checkStorage(),
    checkPdfWorker(),
  ]);

  return (
    <ul className="rounded-lg border border-ufsj-gray/30 bg-card px-6 shadow-sm">
      <StatusRow name="PostgreSQL" error={dbErr} />
      <StatusRow name="Garage (armazenamento)" error={storageErr} />
      <StatusRow name="PDF worker (Chromium)" error={pdfErr} />
    </ul>
  );
}
