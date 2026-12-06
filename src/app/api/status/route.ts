import { NextResponse } from "next/server";
import { brainMode, ILMU } from "@/lib/ai/config";
import { usingSupabase } from "@/lib/db";
import { usageSummary } from "@/lib/ai/usage";

export const dynamic = "force-dynamic";

/** Which brain and store are active. Never returns the key itself. */
export async function GET() {
  const mode = brainMode();
  return NextResponse.json({
    brain: mode,
    speech: mode === "ilmu" ? "ilmu" : "browser",
    store: usingSupabase ? "supabase" : "local",
    models: mode === "ilmu"
      ? { chat: ILMU.chatModel, vision: ILMU.visionModel, asr: ILMU.asrModel, tts: ILMU.ttsModel, voice: ILMU.ttsVoice }
      : null,
    // Counts only (calls, tokens, characters, bytes): never what was said.
    ilmu_usage: await usageSummary().catch(() => null),
  });
}
