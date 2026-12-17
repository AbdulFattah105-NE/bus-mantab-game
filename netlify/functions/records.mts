import { getStore } from "@netlify/blobs";
import type { Config, Context } from "@netlify/functions";

interface RecordEntry {
  id: string;
  name: string;
  durationSec: number;
  score: number;
  meters: number;
  topKmh: number;
  coins: number;
  vehicle: string;
  livery: string;
  country: string;
  createdAt: string;
}

const MAX_DUR_TENTHS = 9_999_999;
const MAX_SCORE = 99_999_999;

function openRecordsStore(context: Context) {
  const isProd = !context.deploy?.context || context.deploy.context === "production";
  return getStore({
    name: isProd ? "busrush-records" : "busrush-records-preview",
    consistency: "strong",
  });
}

function makeSortedKey(durationSec: number, score: number, id: string): string {
  const durTenths = Math.max(0, Math.min(MAX_DUR_TENTHS, Math.round(durationSec * 10)));
  const invDur = String(MAX_DUR_TENTHS - durTenths).padStart(7, "0");
  const sc = Math.max(0, Math.min(MAX_SCORE, Math.round(score)));
  const invScore = String(MAX_SCORE - sc).padStart(8, "0");
  return `run/${invDur}_${invScore}_${Date.now()}_${id}.json`;
}

function sanitizeText(val: unknown, fallback: string, maxLen: number): string {
  if (typeof val !== "string") return fallback;
  const clean = val.replace(/[<>]/g, "").trim().slice(0, maxLen);
  return clean || fallback;
}

function clampNum(val: unknown, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

async function fetchTopRecords(store: ReturnType<typeof getStore>, limit = 15): Promise<RecordEntry[]> {
  const { blobs } = await store.list({ prefix: "run/" });
  const slice = blobs.slice(0, Math.max(limit + 5, 20));
  const items = await Promise.all(
    slice.map(async (b) => {
      try {
        return (await store.get(b.key, { type: "json" })) as RecordEntry | null;
      } catch {
        return null;
      }
    })
  );
  return items
    .filter((r): r is RecordEntry => !!r && typeof r.durationSec === "number")
    .sort((a, b) => (b.durationSec - a.durationSec) || (b.score - a.score))
    .slice(0, limit);
}

export default async (req: Request, context: Context) => {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  };

  try {
    const store = openRecordsStore(context);

    if (req.method === "GET") {
      const records = await fetchTopRecords(store, 15);
      return new Response(
        JSON.stringify({
          records,
          champion: records[0] || null,
          updatedAt: new Date().toISOString(),
        }),
        { status: 200, headers }
      );
    }

    if (req.method === "POST") {
      let body: Record<string, unknown>;
      try {
        body = (await req.json()) as Record<string, unknown>;
      } catch {
        return new Response(JSON.stringify({ error: "Payload JSON tidak valid" }), { status: 400, headers });
      }

      const durationSec = Number(clampNum(body.durationSec, 0, 86400).toFixed(1));
      const score = Math.round(clampNum(body.score, 0, MAX_SCORE));
      if (durationSec < 3 && score < 50) {
        return new Response(
          JSON.stringify({ error: "Perjalanan terlalu singkat untuk dicatat (minimal 3 detik)" }),
          { status: 400, headers }
        );
      }

      const id = crypto.randomUUID().slice(0, 8);
      const entry: RecordEntry = {
        id,
        name: sanitizeText(body.name, "Sopir Nusantara", 20),
        durationSec,
        score,
        meters: Math.round(clampNum(body.meters, 0, 5_000_000)),
        topKmh: Math.round(clampNum(body.topKmh, 0, 350)),
        coins: Math.round(clampNum(body.coins, 0, 100_000)),
        vehicle: sanitizeText(body.vehicle, "Jetbus 3+ SHD", 28),
        livery: sanitizeText(body.livery, "Garuda Emas", 24),
        country: sanitizeText(context.geo?.country?.name, "Indonesia", 32),
        createdAt: new Date().toISOString(),
      };

      const key = makeSortedKey(entry.durationSec, entry.score, entry.id);
      await store.setJSON(key, entry);

      const records = await fetchTopRecords(store, 15);
      const rankIdx = records.findIndex((r) => r.id === entry.id);

      return new Response(
        JSON.stringify({
          ok: true,
          entry,
          rank: rankIdx >= 0 ? rankIdx + 1 : null,
          records,
          champion: records[0] || entry,
        }),
        { status: 201, headers }
      );
    }

    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers });
  } catch (err) {
    console.error("Records API error:", err);
    return new Response(
      JSON.stringify({ error: "Gagal mengakses penyimpanan rekor Netlify", detail: String(err) }),
      { status: 500, headers }
    );
  }
};

export const config: Config = {
  path: "/api/records",
  method: ["GET", "POST"],
};
