import { NextResponse } from "next/server";
import { brainMode, ILMU } from "@/lib/ai/config";
import { usingSupabase } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Which brain and store are active. Never returns the key itself. */
export async function GET() {
  const mode = brainMode();
  return NextResponse.json({
    brain: mode,
    speech: mode === "ilmu" ? "ilmu" : "browser",
    store: usingSupabase ? "supabase" : "local",
    models: mode === "ilmu"
      ? { chat: ILMU.chatModel, asr: ILMU.asrModel, tts: ILMU.ttsModel, voice: ILMU.ttsVoice }
      : null,
  });
}
