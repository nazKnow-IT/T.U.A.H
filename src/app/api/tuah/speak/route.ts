import { NextResponse } from "next/server";
import { z } from "zod";
import { brainMode } from "@/lib/ai/config";
import { ilmuSpeak } from "@/lib/ai/ilmu";

export const dynamic = "force-dynamic";

const Body = z.object({ text: z.string().trim().min(1).max(1000) });

/** Text in, mp3 out (ILMU TTS). Without the key, the browser speaks with its own voice. */
export async function POST(req: Request) {
  if (brainMode() !== "ilmu") return NextResponse.json({ useBrowser: true }, { status: 501 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Teks tidak sah." }, { status: 400 });
  try {
    const audio = await ilmuSpeak(parsed.data.text);
    return new Response(audio, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[speak]", e);
    return NextResponse.json({ useBrowser: true }, { status: 502 });
  }
}
