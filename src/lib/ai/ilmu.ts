import "server-only";
import { ILMU } from "./config";
import { systemPrompt } from "./prompt";
import { recordUsage } from "./usage";
import { runTool, TOOL_SPECS, type ToolContext } from "./tools";

/**
 * ILMU calls (OpenAI-compatible, https://docs.ilmu.ai). Server-side only: the key never
 * reaches the browser. Used only when ILMU_API_KEY is set.
 */

const MAX_TOOL_ROUNDS = 5;

/** Words that mean the question is about this family's data or asks Tuah to do something. */
const FAMILY_RE = new RegExp([
  "tugas", "chore", "kerja rumah", "dapur", "beli", "senarai", "stok", "peti", "luput", "habis",
  "resipi", "masak", "solat", "subuh", "zohor", "asar", "maghrib", "isyak", "cuaca", "hujan",
  "ribut", "servis", "waranti", "alat", "aircond", "ingatkan", "peringatan", "acara", "jadual",
  "kalendar", "markah", "mata", "hari ini", "harini", "apa cerita", "siap", "selesai", "tambah",
  "shopping", "pantry", "recipe", "cook", "weather", "prayer", "remind", "points", "today",
  "lokasi", "tinggal", "pindah", "location", "moved", "live in",
].join("|"));

/** The question names a day other than today. */
const DAY_RE = /\b(esok|besok|lusa|tulat|tomorrow|isnin|selasa|rabu|khamis|jumaat|sabtu|ahad|minggu|hari lagi|\d{1,2} (hb|dis|jan))\b/;

/** Replies are spoken aloud: drop think blocks and markdown, keep plain sentences. */
function plain(text: string) {
  return text
    .replace(/<think>[\s\S]*?<\/think>/g, "")
    .replace(/\*\*|__|`/g, "")
    .replace(/^\s*(?:[-*•]|\d+[.)])\s+/gm, "")
    .replace(/^#+\s*/gm, "")
    .replace(/\s*\n+\s*/g, " ")
    .trim();
}

/** Spoken replies stay short: keep whole sentences up to about 320 characters. */
function short(text: string, max = 320) {
  if (text.length <= max) return text;
  let out = "";
  for (const s of text.match(/[^.!?]+[.!?]*/g) ?? [text]) {
    if ((out + s).length > max) break;
    out += s;
  }
  return (out || text.slice(0, max)).trim();
}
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
  let nudged = false;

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
    await recordUsage({
      kind: "chat", model: ILMU.chatModel,
      prompt_tokens: data.usage?.prompt_tokens ?? 0, completion_tokens: data.usage?.completion_tokens ?? 0,
    });
    const msg = data.choices?.[0]?.message ?? {};
    const calls: ToolCall[] = msg.tool_calls ?? [];
    if (!calls.length) {
      // Family data or an action, answered without a tool: the answer is a guess, or claims
      // something was done when it was not. Ask once more, with the tools.
      if (!nudged && !used.length && FAMILY_RE.test(text.toLowerCase())) {
        nudged = true;
        messages.push({
          role: "user",
          content: "(Sistem: soalan tadi tentang data atau tindakan keluarga. Panggil tool yang sesuai dahulu, kemudian jawab. Jangan kata sesuatu sudah dibuat tanpa tool.)",
        });
        continue;
      }
      const reply = short(plain(String(msg.content ?? "")));
      return { reply: reply || "Maaf, Tuah tak dapat jawab sekarang.", tools: used };
    }
    messages.push({ role: "assistant", content: msg.content ?? null, tool_calls: calls });
    for (const c of calls) {
      let args: Record<string, unknown> = {};
      try { args = JSON.parse(c.function.arguments || "{}"); } catch { /* keep empty */ }
      // "Bila maghrib?" means today, even right after a question about lusa.
      if (c.function.name === "get_prayer_times" && !DAY_RE.test(text.toLowerCase())) args.days_from_today = 0;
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
  await recordUsage({ kind: "asr", model: ILMU.asrModel, bytes: audio.size });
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
  const audio = await res.arrayBuffer();
  await recordUsage({ kind: "tts", model: ILMU.ttsModel, chars: Math.min(text.length, 1000), bytes: audio.byteLength });
  return audio;
}

/**
 * Photo proof check: does the photo show this chore done? Uses the chat model with an image
 * (ilmu-vision, OpenAI-style image_url content). Returns a short Malay reason for the family to see.
 */
export async function ilmuCheckPhoto(task: string, imageDataUrl: string): Promise<{ pass: boolean; reason: string }> {
  const res = await ilmuFetch("/chat/completions", {
    method: "POST",
    headers: { ...headers(), "Content-Type": "application/json" },
    body: JSON.stringify({
      model: ILMU.visionModel,
      temperature: 0,
      max_tokens: 120,
      messages: [
        {
          role: "system",
          content: 'Kamu menyemak gambar bukti tugasan rumah. Balas JSON sahaja: {"lulus": true|false, "sebab": "satu ayat pendek dalam Bahasa Melayu"}. Lulus hanya jika gambar ialah foto sebenar yang menunjukkan hasil tugasan itu (contoh: kain sudah dilipat, lantai bersih). Gagal jika gambar ialah tangkapan skrin, gambar tiada kaitan, atau tidak jelas.',
        },
        {
          role: "user",
          content: [
            { type: "text", text: `Tugasan: ${task}` },
            { type: "image_url", image_url: { url: imageDataUrl } },
          ],
        },
      ],
    }),
  }, 60_000);
  const data = await res.json();
  await recordUsage({
    kind: "vision", model: ILMU.visionModel, bytes: imageDataUrl.length,
    prompt_tokens: data.usage?.prompt_tokens ?? 0, completion_tokens: data.usage?.completion_tokens ?? 0,
  });
  const raw = String(data.choices?.[0]?.message?.content ?? "").replace(/<think>[\s\S]*?<\/think>/g, "");
  const json = raw.match(/\{[\s\S]*\}/)?.[0];
  try {
    const o = JSON.parse(json ?? "{}");
    return { pass: Boolean(o.lulus), reason: String(o.sebab ?? "").slice(0, 200) || "Gambar telah disemak." };
  } catch {
    return { pass: /lulus|ya|yes/i.test(raw), reason: raw.trim().slice(0, 200) || "Gambar telah disemak." };
  }
}
