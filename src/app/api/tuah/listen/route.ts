import { NextResponse } from "next/server";
import { brainMode } from "@/lib/ai/config";
import { guardedContext } from "@/lib/ai/brain";
import { ilmuTranscribe } from "@/lib/ai/ilmu";
import { overDailyLimit } from "@/lib/ai/usage";

export const dynamic = "force-dynamic";
const MAX_BYTES = 10 * 1024 * 1024;

/** Audio in, text out (ILMU ASR). Without the key, the browser does speech recognition itself. */
export async function POST(req: Request) {
  if (brainMode() !== "ilmu") return NextResponse.json({ useBrowser: true }, { status: 501 });
  const form = await req.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!(audio instanceof Blob) || audio.size === 0) {
    return NextResponse.json({ error: "Tiada audio." }, { status: 400 });
  }
  if (audio.size > MAX_BYTES) return NextResponse.json({ error: "Rakaman terlalu panjang." }, { status: 413 });
  // Only a family member (parents unlocked with the PIN) may spend ILMU credit.
  const g = await guardedContext(String(form?.get("memberId") ?? ""));
  if ("error" in g) return NextResponse.json({ error: g.error, needPin: g.needPin }, { status: g.status });
  if (await overDailyLimit()) return NextResponse.json({ useBrowser: true }, { status: 429 });
  const names = g.ctx.members.map((m) => m.name).join(", ");
  const ext = audio.type.includes("ogg") ? "ogg" : audio.type.includes("mp4") ? "m4a" : "webm";
  try {
    const text = await ilmuTranscribe(audio, `ucapan.${ext}`, `Tuah, ${names}`);
    return NextResponse.json({ text });
  } catch (e) {
    console.error("[listen]", e);
    return NextResponse.json({ error: "Tuah tak dapat dengar dengan jelas. Cuba lagi." }, { status: 502 });
  }
}
