import { NextResponse } from "next/server";
import { z } from "zod";
import { brainMode } from "@/lib/ai/config";
import { guardedContext } from "@/lib/ai/brain";
import { ilmuSpeak } from "@/lib/ai/ilmu";
import { overDailyLimit } from "@/lib/ai/usage";

export const dynamic = "force-dynamic";

const Body = z.object({ memberId: z.string().min(1), text: z.string().trim().min(1).max(1000) });

/** Text in, mp3 out (ILMU TTS). Without the key, the browser speaks with its own voice. */
export async function POST(req: Request) {
  if (brainMode() !== "ilmu") return NextResponse.json({ useBrowser: true }, { status: 501 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Teks tidak sah." }, { status: 400 });
  // Only a family member (parents unlocked with the PIN) may spend ILMU credit.
  const g = await guardedContext(parsed.data.memberId);
  if ("error" in g) return NextResponse.json({ error: g.error, needPin: g.needPin }, { status: g.status });
  if (await overDailyLimit()) return NextResponse.json({ useBrowser: true }, { status: 429 });
  try {
    const audio = await ilmuSpeak(parsed.data.text);
    return new Response(audio, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[speak]", e);
    return NextResponse.json({ useBrowser: true }, { status: 502 });
  }
}
