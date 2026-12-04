import "server-only";
import { ILMU } from "./config";
import { systemPrompt } from "./prompt";
import { runTool, TOOL_SPECS, type ToolContext } from "./tools";

/**
 * ILMU calls (OpenAI-compatible, https://docs.ilmu.ai). Server-side only: the key never
 * reaches the browser. Used only when ILMU_API_KEY is set.
 */

const MAX_TOOL_ROUNDS = 5;
const headers = () => ({ Authorization: `Bearer ${ILMU.key}` });

type ChatMsg =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };
type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };

async function ilmuFetch(path: string, init: RequestInit, timeoutMs = 45_000) {
  const res = await fetch(`${ILMU.baseUrl}${path}`, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`ILMU ${path} ${res.status}: ${body.slice(0, 300)}`);
  }
  return res;
}

export async function ilmuBrain(
  ctx: ToolContext,
  text: string,
  history: { role: "user" | "assistant"; text: string }[],
): Promise<{ reply: string; tools: string[] }> {
  const messages: ChatMsg[] = [
    { role: "system", content: systemPrompt(ctx.speaker, ctx.members) },
    ...history.slice(-8).map((h) => ({ role: h.role, content: h.text }) as ChatMsg),
    { role: "user", content: text },
  ];
  const used: string[] = [];

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    const res = await ilmuFetch("/chat/completions", {
      method: "POST",
      headers: { ...headers(), "Content-Type": "application/json" },
      body: JSON.stringify({
        model: ILMU.chatModel,
        messages,
        temperature: 0.4,
        max_tokens: 400,
        // Last round: no more tools, force a spoken answer.
        ...(round < MAX_TOOL_ROUNDS ? { tools: TOOL_SPECS, tool_choice: "auto" } : {}),
      }),
    });
    const data = await res.json();
    const msg = data.choices?.[0]?.message ?? {};
    const calls: ToolCall[] = msg.tool_calls ?? [];
    if (!calls.length) {
      const reply = String(msg.content ?? "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
      return { reply: reply || "Maaf, Tuah tak dapat jawab sekarang.", tools: used };
    }
    messages.push({ role: "assistant", content: msg.content ?? null, tool_calls: calls });
    for (const c of calls) {
      let args: Record<string, unknown> = {};
      try { args = JSON.parse(c.function.arguments || "{}"); } catch { /* keep empty */ }
      used.push(c.function.name);
      const out = await runTool(ctx, c.function.name, args);
      messages.push({ role: "tool", tool_call_id: c.id, content: JSON.stringify(out) });
    }
  }
  return { reply: "Maaf, soalan itu terlalu panjang untuk Tuah. Cuba tanya sedikit demi sedikit.", tools: used };
}

/** Speech to text with ilmu-asr-v4.2. Accepts webm/ogg/mp3/wav/m4a. */
export async function ilmuTranscribe(audio: Blob, filename: string, hint: string): Promise<string> {
  const form = new FormData();
  form.append("file", audio, filename);
  form.append("model", ILMU.asrModel);
  form.append("language", "ms");
  form.append("response_format", "json");
  if (hint) form.append("prompt", hint);
  const res = await ilmuFetch("/audio/transcriptions", { method: "POST", headers: headers(), body: form }, 60_000);
  const data = await res.json();
  return String(data.text ?? "").trim();
}

/** Text to speech with ilmu-tts-v2.1. Returns mp3 bytes. */
export async function ilmuSpeak(text: string): Promise<ArrayBuffer> {
  const res = await ilmuFetch("/audio/speech", {
    method: "POST",
    headers: { ...headers(), "Content-Type": "application/json" },
    body: JSON.stringify({
      model: ILMU.ttsModel,
      voice: ILMU.ttsVoice,
      input: text.slice(0, 1000),
      response_format: "mp3",
      language: "ms",
      pronunciation_dictionary: { TUAH: "tu-ah", Tuah: "tu-ah", ILMU: "il-mu", MET: "met" },
    }),
  });
  return res.arrayBuffer();
}
