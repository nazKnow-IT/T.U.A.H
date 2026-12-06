import "server-only";

/**
 * The one switch: with ILMU_API_KEY set, Tuah thinks, listens and speaks with ILMU.
 * Without it, Tuah uses the offline brain and the browser does speech.
 */
export const ILMU = {
  key: (process.env.ILMU_API_KEY ?? "").trim(),
  baseUrl: (process.env.ILMU_BASE_URL || "https://api.ilmu.ai/v1").replace(/\/$/, ""),
  chatModel: process.env.ILMU_CHAT_MODEL || "ilmu-mini-v3.3",
  visionModel: process.env.ILMU_VISION_MODEL || "ilmu-vision-v1.3",
  asrModel: process.env.ILMU_ASR_MODEL || "ilmu-asr-v4.2",
  ttsModel: process.env.ILMU_TTS_MODEL || "ilmu-tts-v2.1",
  ttsVoice: process.env.ILMU_TTS_VOICE || "voice_4",
};

export type BrainMode = "ilmu" | "offline";
export const brainMode = (): BrainMode => (ILMU.key ? "ilmu" : "offline");
