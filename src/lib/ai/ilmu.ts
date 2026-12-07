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
  "lokasi", "tinggal", "pindah", "location", "moved", "live in", "belanja", "perbelanjaan", "spend",
  "taklimat", "briefing", "selamat pagi", "berita", "news", "isu semasa",
].join("|"));

/** News questions: the headlines are fetched first so the answer is never made up. */
const NEWS_RE = /\b(berita|news|tajuk utama|isu semasa|headlines?)\b/;

/** The question names a day other than today. */
const DAY_RE = /\b(esok|besok|lusa|tulat|tomorrow|isnin|selasa|rabu|khamis|jumaat|sabtu|ahad|minggu|hari lagi|\d{1,2} (hb|dis|jan))\b/;

/** Questions and searches get a fuller JARVIS-style answer; commands and chit-chat stay short. */
export const DETAIL_RE = /\?|\b(apa|apakah|kenapa|mengapa|bagaimana|macam ?mana|camne|bila|berapa|siapa|di ?mana|terangkan|jelaskan|ceritakan|cerita|beritahu|info|maklumat|cari|carikan|senaraikan|taklimat|selamat pagi|briefing|what|why|how|when|who|where|explain|tell me|search|find)\b/;

/** A briefing or day summary: answered from get_today_summary, fetched before the model runs. */
const BRIEFING_RE = /\b(taklimat|briefing|selamat pagi|apa cerita hari ini|ringkasan hari)\b/;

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
  detail = false,
): Promise<{ reply: string; tools: string[]; detail: boolean }> {
  const messages: ChatMsg[] = [
    { role: "system", content: systemPrompt(ctx.speaker, ctx.members, detail) },
    ...history.slice(-8).map((h) => ({ role: h.role, content: h.text }) as ChatMsg),
    { role: "user", content: text },
  ];
  const used: string[] = [];

  // A briefing must come from the family's real data, never from the model's guess:
  // fetch today's summary first and give it to the model with the question.
  if (BRIEFING_RE.test(text.toLowerCase())) {
    const summary = await runTool(ctx, "get_today_summary", {});
    used.push("get_today_summary");
    messages[messages.length - 1] = {
      role: "user",
      content: `${text}\n\n(Sistem: data keluarga hari ini dari get_today_summary. Guna data ini sahaja, jangan reka:)\n${JSON.stringify(summary)}`,
    };
  }
  if (NEWS_RE.test(text.toLowerCase()) && !used.length) {
    const news = await runTool(ctx, "get_news", { count: 3 });
    used.push("get_news");
    messages[messages.length - 1] = {
      role: "user",
      content: `${text}

(Sistem: tajuk berita terkini dari get_news. Berita pertama ialah berita utama. Guna tajuk ini sahaja, jangan reka butiran yang tiada. Jawab dalam bahasa yang sama dengan soalan di atas:)
${JSON.stringify(news)}`,
    };
  }
  let nudged = false;

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    const res = await ilmuFetch("/chat/completions", {
      method: "POST",
      headers: { ...headers(), "Content-Type": "application/json" },
      body: JSON.stringify({
        model: ILMU.chatModel,
        messages,
        temperature: detail ? 0.2 : 0.4,
        max_tokens: detail ? 900 : 400,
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
      const reply = short(plain(String(msg.content ?? "")), detail ? 1000 : 320);
      return { reply: reply || "Maaf, Tuah tak dapat jawab sekarang.", tools: used, detail: detail && Boolean(reply) };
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
  return { reply: "Maaf, soalan itu terlalu panjang untuk Tuah. Cuba tanya sedikit demi sedikit.", tools: used, detail: false };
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

export type ReceiptLine = { line: string; name: string; qty: number; pantry: string | null; list: string | null };

/**
 * Grocery receipt → items, with ilmu-vision-v1.3 (built for printed documents). The model also
 * matches each line to the family's own pantry and shopping list names, so "GULA PASIR 1KG"
 * becomes "Gula". Matches are checked again on the server; nothing is saved here.
 */
export async function ilmuReadReceipt(
  imageDataUrl: string, pantry: { name: string; unit: string }[], listNames: string[],
): Promise<{ shop: string; total: number; date: string; items: ReceiptLine[] }> {
  const res = await ilmuFetch("/chat/completions", {
    method: "POST",
    headers: { ...headers(), "Content-Type": "application/json" },
    body: JSON.stringify({
      model: ILMU.visionModel,
      temperature: 0,
      max_tokens: 900,
      messages: [
        {
          role: "system",
          content: [
            "Kamu membaca resit kedai runcit Malaysia. Balas JSON sahaja, tiada teks lain:",
            '{"kedai": "nama kedai atau kosong", "jumlah": 0, "tarikh": "YYYY-MM-DD atau kosong", "barang": [{"baris": "teks asal pada resit", "nama": "nama ringkas dalam Bahasa Melayu, contoh Gula", "kuantiti": 1, "stok": "nama dari SENARAI STOK atau null", "senarai": "nama dari SENARAI BELI atau null"}]}',
            "jumlah ialah JUMLAH BESAR yang dibayar dalam RM (nombor sahaja, contoh 45.80). tarikh ialah tarikh pada resit.",
            "Dalam barang, hanya barang makanan dan barang dapur. Abaikan baris jumlah, cukai, diskaun, bayaran dan baki.",
            "Kuantiti biasanya pada baris di bawah nama barang, contoh \"3 x 2.49\" bermaksud 3 unit dibeli. Jika tiada, 1.",
            "Jika barang padan dengan stok, kira kuantiti dalam unit stok itu: contoh stok Telur unit biji, resit TELUR 10BJ x 1 = 10. Stok Gula unit kg, GULA 1KG x 2 = 2.",
            "stok dan senarai mesti sama tepat dengan nama dalam senarai yang diberi, atau null.",
          ].join("\n"),
        },
        {
          role: "user",
          content: [
            { type: "text", text: `SENARAI STOK (nama dan unit): ${JSON.stringify(pantry.map((p) => ({ nama: p.name, unit: p.unit })))}\nSENARAI BELI: ${JSON.stringify(listNames)}` },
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
  let o: { kedai?: unknown; jumlah?: unknown; tarikh?: unknown; barang?: unknown } = {};
  try { o = JSON.parse(raw.match(/\{[\s\S]*\}/)?.[0] ?? "{}"); } catch { /* unreadable */ }
  const rows = Array.isArray(o.barang) ? (o.barang as Record<string, unknown>[]) : [];
  const pick = (v: unknown, names: string[]) => {
    const s = typeof v === "string" ? v.trim().toLowerCase() : "";
    return names.find((n) => n.toLowerCase() === s) ?? null;
  };
  return {
    shop: String(o.kedai ?? "").slice(0, 60),
    total: Math.max(0, Math.round((Number(String(o.jumlah ?? 0).replace(/[^\d.]/g, "")) || 0) * 100) / 100),
    date: /^\d{4}-\d{2}-\d{2}$/.test(String(o.tarikh ?? "")) ? String(o.tarikh) : "",
    items: rows.slice(0, 40).map((r) => ({
      line: String(r.baris ?? r.nama ?? "").slice(0, 80),
      name: String(r.nama ?? r.baris ?? "").trim().slice(0, 40),
      qty: Math.min(99, Math.max(1, Math.round(Number(r.kuantiti) || 1))),
      pantry: pick(r.stok, pantry.map((p) => p.name)),
      list: pick(r.senarai, listNames),
    })).filter((r) => r.name),
  };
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

/**
 * "Tuah, apa ni?" with a photo: ILMU Vision looks at it and answers JARVIS-style, knowing the
 * family's pantry (so "boleh masak apa?" works). The photo is not stored.
 */
export async function ilmuSeeImage(ctx: ToolContext, text: string, imageDataUrl: string): Promise<string> {
  const pantry = (await runTool(ctx, "get_pantry", {})) as { barang: string }[];
  const stock = Array.isArray(pantry) ? pantry.map((p) => p.barang).join(", ") : "";
  const res = await ilmuFetch("/chat/completions", {
    method: "POST",
    headers: { ...headers(), "Content-Type": "application/json" },
    body: JSON.stringify({
      model: ILMU.visionModel,
      temperature: 0.2,
      max_tokens: 700,
      messages: [
        {
          role: "system",
          content: `${systemPrompt(ctx.speaker, ctx.members, true)}
- Pengguna menghantar gambar. Lihat gambar dengan teliti dan jawab soalannya tentang gambar itu.
- Sebut apa yang kamu nampak dengan tepat. Jika tidak pasti atau gambar kabur, katakan dengan jujur, jangan teka.
- Barang dalam stok dapur keluarga: ${stock || "tiada data"}. Guna ini jika soalan tentang masakan atau dapur.
- Jangan cuba kenal pasti siapa orang dalam gambar dari wajah mereka.`,
        },
        {
          role: "user",
          content: [
            { type: "text", text },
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
  return short(plain(String(data.choices?.[0]?.message?.content ?? "")), 1000);
}

// ---------- News wall ----------
async function ilmuJson(system: string, user: string, maxTokens: number): Promise<Record<string, unknown>> {
  const res = await ilmuFetch("/chat/completions", {
    method: "POST",
    headers: { ...headers(), "Content-Type": "application/json" },
    body: JSON.stringify({
      model: ILMU.chatModel, temperature: 0.1, max_tokens: maxTokens,
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
    }),
  }, 40_000);
  const data = await res.json();
  await recordUsage({
    kind: "chat", model: ILMU.chatModel,
    prompt_tokens: data.usage?.prompt_tokens ?? 0, completion_tokens: data.usage?.completion_tokens ?? 0,
  });
  const raw = String(data.choices?.[0]?.message?.content ?? "").replace(/<think>[\s\S]*?<\/think>/g, "");
  try { return JSON.parse(raw.match(/\{[\s\S]*\}/)?.[0] ?? "{}"); } catch { return {}; }
}

/** Two to four search words for a headline's topic, e.g. "SPM bocor". */
export async function ilmuNewsQuery(headline: string): Promise<string> {
  const o = await ilmuJson(
    'Beri kata kunci carian berita untuk topik tajuk ini. Balas JSON sahaja: {"carian": "2 atau 3 perkataan"}. Topik umum, bukan butiran, tanpa nama orang. Guna perkataan dari tajuk, contoh "SPM bocor" atau "banjir Kelantan".',
    headline, 60,
  );
  return String(o.carian ?? "").replace(/["']/g, "").trim().slice(0, 60);
}

export type NewsBrief = {
  ringkasan: string; angka: { nilai: string; maksud: string }[];
  kenyataan: { siapa: string; kata: string }[]; berkaitan: string[]; tonton: string[];
};

/** The panels of the news wall, written only from the given headlines. */
export async function ilmuNewsBrief(topic: string, headlines: { tajuk: string; sumber: string }[]): Promise<NewsBrief> {
  const o = await ilmuJson([
    "Kamu penganalisis berita untuk keluarga Malaysia. Kamu hanya diberi tajuk berita tentang satu topik.",
    "Balas JSON sahaja, tiada teks lain:",
    '{"ringkasan": "ulasan penuh 90 hingga 140 patah perkataan: apa berlaku, siapa terlibat, kenapa penting, apa seterusnya", "angka": [{"nilai": "nombor atau jumlah yang ditulis dalam tajuk", "maksud": "apa nombor itu, pendek"}], "kenyataan": [{"siapa": "orang atau pihak", "kata": "apa mereka kata atau buat, pendek"}], "berkaitan": ["topik lain yang berkaitan, 2 hingga 4 perkataan"], "tonton": ["frasa carian video YouTube"]}',
    "Peraturan: guna fakta dalam tajuk sahaja, jangan reka. angka hanya nombor yang memang ada dalam tajuk (paling banyak 4, boleh kosong).",
    "kenyataan: reaksi dan kenyataan pihak yang disebut dalam tajuk (paling banyak 4). berkaitan: 4 topik. tonton: 3 frasa.",
    "ringkasan ialah ulasan berita itu sahaja: jangan sebut angka, kenyataan, topik berkaitan atau video di dalamnya.",
    "Tulis dalam Bahasa Melayu biasa, tiada markdown.",
  ].join("\n"), `TOPIK: ${topic}\nTAJUK:\n${headlines.slice(0, 30).map((h) => `- ${h.tajuk} (${h.sumber})`).join("\n")}`, 900);
  const arr = (v: unknown) => (Array.isArray(v) ? v : []);
  const txt = (v: unknown, n: number) => String(v ?? "").replace(/\*+/g, "").trim().slice(0, n);
  return {
    ringkasan: txt(o.ringkasan, 1200),
    angka: arr(o.angka).map((a) => ({ nilai: txt(a?.nilai, 30), maksud: txt(a?.maksud, 80) })).filter((a) => a.nilai && /\d/.test(a.nilai)).slice(0, 4),
    kenyataan: arr(o.kenyataan).map((k) => ({ siapa: txt(k?.siapa, 50), kata: txt(k?.kata, 160) })).filter((k) => k.siapa && k.kata).slice(0, 4),
    berkaitan: arr(o.berkaitan).map((b) => txt(b, 40)).filter(Boolean).slice(0, 4),
    tonton: arr(o.tonton).map((b) => txt(b, 60)).filter(Boolean).slice(0, 3),
  };
}

// ---------- Recipe and knowledge walls ----------
export type WallTopic = { jenis: "resipi" | "ilmu"; topik: string; wiki_ms: string; wiki_en: string };

/** What the question is about: a dish, or a thing to explain, with Wikipedia page names. */
export async function ilmuWallTopic(question: string): Promise<WallTopic> {
  const o = await ilmuJson([
    "Tentukan topik soalan ini. Balas JSON sahaja:",
    '{"jenis": "resipi atau ilmu", "topik": "nama masakan atau benda, 1 hingga 4 perkataan", "wiki_ms": "tajuk rencana Wikipedia Bahasa Melayu", "wiki_en": "English Wikipedia article title"}',
    'jenis "resipi" jika tentang memasak atau masakan, selain itu "ilmu". Contoh: "apa itu paracetamol" -> {"jenis":"ilmu","topik":"Paracetamol","wiki_ms":"Parasetamol","wiki_en":"Paracetamol"}.',
  ].join("\n"), question, 120);
  const s = (v: unknown) => String(v ?? "").replace(/["]/g, "").trim().slice(0, 60);
  return { jenis: o.jenis === "resipi" ? "resipi" : "ilmu", topik: s(o.topik), wiki_ms: s(o.wiki_ms), wiki_en: s(o.wiki_en) };
}

export type KnowledgeBrief = {
  ringkasan: string; fakta: string[]; angka: { nilai: string; maksud: string }[];
  amaran: string; berkaitan: string[]; tonton: string[];
};

/** The panels of a knowledge wall, from the Wikipedia summary and well-known facts. */
export async function ilmuKnowledgeBrief(question: string, topic: string, wiki: string): Promise<KnowledgeBrief> {
  const o = await ilmuJson([
    "Kamu JARVIS untuk keluarga Malaysia. Terangkan topik ini dengan jelas untuk keluarga. Balas JSON sahaja:",
    '{"ringkasan": "penerangan 80 hingga 120 patah perkataan yang menjawab soalan", "fakta": ["5 fakta penting, setiap satu satu ayat pendek"], "angka": [{"nilai": "nombor penting", "maksud": "apa nombor itu"}], "amaran": "nasihat keselamatan jika topik tentang kesihatan, ubat, makanan atau bahaya, selain itu kosong", "berkaitan": ["4 topik berkaitan, 1 hingga 3 perkataan"], "tonton": ["3 frasa carian video YouTube"]}',
    "Guna RUJUKAN WIKIPEDIA jika ada, dan fakta umum yang pasti sahaja. Jangan reka nombor. angka paling banyak 4, boleh kosong.",
    "Untuk ubat: jangan beri dos untuk orang tertentu; suruh baca label atau tanya ahli farmasi atau doktor.",
    "Bahasa Melayu biasa, tiada markdown.",
  ].join("\n"), `SOALAN: ${question}\nTOPIK: ${topic}\nRUJUKAN WIKIPEDIA: ${wiki || "(tiada)"}`, 900);
  const arr = (v: unknown) => (Array.isArray(v) ? v : []);
  const txt = (v: unknown, n: number) => String(v ?? "").replace(/\*+/g, "").trim().slice(0, n);
  return {
    ringkasan: txt(o.ringkasan, 1000),
    fakta: arr(o.fakta).map((f) => txt(f, 200)).filter(Boolean).slice(0, 5),
    angka: arr(o.angka).map((a) => ({ nilai: txt(a?.nilai, 24), maksud: txt(a?.maksud, 80) })).filter((a) => a.nilai && /\d/.test(a.nilai)).slice(0, 4),
    amaran: ((t) => (t.length < 450 ? t : t.slice(0, t.lastIndexOf(".", 450) + 1) || t.slice(0, 450)))(txt(o.amaran, 2000)),
    berkaitan: arr(o.berkaitan).map((b) => txt(b, 40)).filter(Boolean).slice(0, 4),
    tonton: arr(o.tonton).map((b) => txt(b, 60)).filter(Boolean).slice(0, 3),
  };
}

export type RecipeBrief = { tentang: string; tip: string[]; bahan: string[]; langkah: string[]; minit: number };

/** About a dish and tips; for a dish not in Tuah's own list, also its ingredients and steps. */
export async function ilmuRecipeBrief(dish: string, known: boolean): Promise<RecipeBrief> {
  const o = await ilmuJson([
    "Kamu tukang masak rumah Malaysia. Balas JSON sahaja:",
    known
      ? '{"tentang": "2 ayat tentang masakan ini dan asal-usulnya", "tip": ["3 tip memasak pendek"]}'
      : '{"tentang": "2 ayat tentang masakan ini", "tip": ["3 tip memasak pendek"], "bahan": ["bahan utama, nama ringkas Bahasa Melayu, contoh ayam, bawang merah, kicap manis"], "langkah": ["4 hingga 6 langkah pendek"], "minit": 30}',
    "Bahasa Melayu biasa, tiada markdown.",
  ].join("\n"), `MASAKAN: ${dish}`, known ? 300 : 700);
  const arr = (v: unknown) => (Array.isArray(v) ? v : []);
  const txt = (v: unknown, n: number) => String(v ?? "").replace(/\*+/g, "").trim().slice(0, n);
  return {
    tentang: txt(o.tentang, 400),
    tip: arr(o.tip).map((t) => txt(t, 160)).filter(Boolean).slice(0, 3),
    bahan: arr(o.bahan).map((b) => txt(b, 40).toLowerCase()).filter(Boolean).slice(0, 12),
    langkah: arr(o.langkah).map((l) => txt(l, 200)).filter(Boolean).slice(0, 6),
    minit: Math.min(240, Math.max(5, Math.round(Number(o.minit) || 30))),
  };
}
