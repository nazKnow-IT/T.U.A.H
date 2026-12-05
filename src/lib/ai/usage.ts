import "server-only";
import { table } from "../db";

/**
 * ILMU usage log, to watch the credit. One row per call: counts only, never the audio or text.
 * A daily cap (ILMU_DAILY_LIMIT, default 300 calls) protects the credit: once reached, Tuah
 * falls back to the offline brain and the browser's voice until tomorrow (Malaysia time).
 */

export type UsageKind = "chat" | "asr" | "tts" | "vision";
export type UsageRow = {
  id: string; kind: UsageKind; model: string; prompt_tokens: number; completion_tokens: number;
  chars: number; bytes: number; ok: boolean; created_at: string;
};

export const DAILY_LIMIT = Math.max(1, Number(process.env.ILMU_DAILY_LIMIT) || 300);

/** Never throws: a logging failure must not break Tuah. */
export async function recordUsage(row: Partial<UsageRow> & { kind: UsageKind; model: string }) {
  try {
    await table<UsageRow>("ilmu_usage").insert({
      prompt_tokens: 0, completion_tokens: 0, chars: 0, bytes: 0, ok: true, ...row,
    });
  } catch (e) {
    console.error("[usage] not recorded", e);
  }
}

/** Start of today in Malaysia (UTC+8), as an ISO timestamp. */
function startOfTodayMy() {
  const now = new Date(Date.now() + 8 * 3_600_000);
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 8 * 3_600_000).toISOString();
}

function sum(rows: UsageRow[]) {
  const by: Record<string, { calls: number; failed: number; prompt_tokens: number; completion_tokens: number; chars: number; bytes: number }> = {};
  for (const r of rows) {
    const b = (by[r.kind] ??= { calls: 0, failed: 0, prompt_tokens: 0, completion_tokens: 0, chars: 0, bytes: 0 });
    b.calls += 1;
    if (!r.ok) b.failed += 1;
    b.prompt_tokens += r.prompt_tokens;
    b.completion_tokens += r.completion_tokens;
    b.chars += r.chars;
    b.bytes += r.bytes;
  }
  return { calls: rows.length, by_kind: by };
}

export async function usageSummary() {
  const rows = await table<UsageRow>("ilmu_usage").list({}, "created_at");
  const since = startOfTodayMy();
  const today = rows.filter((r) => r.created_at >= since);
  return { daily_limit: DAILY_LIMIT, today: sum(today), all_time: sum(rows) };
}

export async function overDailyLimit(): Promise<boolean> {
  try {
    const since = startOfTodayMy();
    const rows = await table<UsageRow>("ilmu_usage").list({}, "created_at");
    return rows.filter((r) => r.created_at >= since).length >= DAILY_LIMIT;
  } catch {
    return false;
  }
}
