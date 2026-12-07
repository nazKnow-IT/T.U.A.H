import "server-only";
import { table } from "../db";
import { speakerAllowed } from "../auth/pin";
import { getFamily, getMembers } from "../family";
import type { Message } from "../types";
import { brainMode, type BrainMode } from "./config";
import { DETAIL_RE, ilmuBrain, ilmuSeeImage } from "./ilmu";
import { offlineBrain } from "./offline";
import type { ToolContext } from "./tools";
import { overDailyLimit } from "./usage";

const COMMAND_RE = /\b(dah|sudah|siap|selesai|tambah|masukkan|ingatkan|nak beli|kena beli|tinggal|duduk|pindah|lokasi|moved?|live in|living in|umumkan|buat pengumuman|beritahu|bagitahu|bagitau|pesan|suruh)\b|^(tolong )?beli\b/;
const ACTION_TOOLS = new Set(["mark_bought", "complete_chore", "add_to_shopping_list", "set_reminder", "set_location", "send_announcement"]);

export type TuahAnswer = { reply: string; tools: string[]; brain: BrainMode; fellBack?: boolean; detail?: boolean };

export async function contextFor(memberId: string): Promise<ToolContext | null> {
  const family = await getFamily();
  const members = await getMembers(family.id);
  const speaker = members.find((m) => m.id === memberId);
  return speaker ? { familyId: family.id, family, speaker, members } : null;
}

/**
 * Context for an API call, or the error to return: unknown member (404), or a parent who has
 * not signed in on this device (401, needPin).
 */
export async function guardedContext(memberId: string): Promise<{ ctx: ToolContext } | { error: string; status: number; needPin?: boolean }> {
  const ctx = await contextFor(memberId);
  if (!ctx) return { error: "Ahli keluarga tidak dijumpai.", status: 404 };
  if (!(await speakerAllowed(ctx.family, ctx.speaker))) {
    return { error: `${ctx.speaker.name}, sila log masuk dengan PIN dahulu.`, status: 401, needPin: true };
  }
  return { ctx };
}

/** One turn: question in, short spoken answer out. Saves text only, never audio. */
export async function askTuah(ctx: ToolContext, text: string, image?: string): Promise<TuahAnswer> {
  const msgs = table<Message>("messages");
  const history = (await msgs.list({ family_id: ctx.familyId, member_id: ctx.speaker.id }, "created_at"))
    // Only the current conversation: older answers hold stale numbers the model may copy.
    .filter((m) => Date.now() - new Date(m.created_at).getTime() < 15 * 60_000)
    .slice(-6)
    .map((m) => ({ role: m.role, text: m.text }));

  let answer: TuahAnswer | null = null;
  const useIlmu = brainMode() === "ilmu" && !(await overDailyLimit());

  // A photo with the question: ILMU Vision answers. The photo itself is never saved.
  if (image) {
    if (!useIlmu) {
      answer = { reply: "Tuah perlukan ILMU untuk melihat gambar. Cuba lagi sebentar nanti.", tools: [], brain: "offline" };
    } else {
      try {
        const reply = await ilmuSeeImage(ctx, text, image);
        answer = { reply: reply || "Maaf, Tuah tak dapat lihat gambar itu dengan jelas.", tools: ["see_image"], brain: "ilmu", detail: Boolean(reply) };
      } catch (e) {
        console.error("[tuah] image failed", e);
        answer = { reply: "Maaf, Tuah tak dapat baca gambar itu sekarang. Cuba lagi.", tools: [], brain: "ilmu" };
      }
    }
    const base = { family_id: ctx.familyId, member_id: ctx.speaker.id, brain: answer.brain };
    await msgs.insert({ ...base, role: "user", text: `[gambar] ${text}`, tools_used: [] });
    await msgs.insert({ ...base, role: "assistant", text: answer.reply, tools_used: answer.tools });
    return answer;
  }

  // Clear commands ("dah beli telur", "dah siap sapu lantai", "tambah gula dalam senarai") go
  // through the exact command parser even with ILMU: it never claims a change it did not make.
  if (useIlmu && COMMAND_RE.test(text.toLowerCase())) {
    const quick = await offlineBrain(ctx, text);
    if (quick.final || quick.tools.some((t) => ACTION_TOOLS.has(t))) {
      answer = { reply: quick.reply, tools: quick.tools, brain: "offline" };
    }
  }

  if (answer) {
    // handled above
  } else if (useIlmu) {
    try {
      const detail = !COMMAND_RE.test(text.toLowerCase()) && DETAIL_RE.test(text.toLowerCase());
      answer = { ...(await ilmuBrain(ctx, text, history, detail)), brain: "ilmu" };
    } catch (e) {
      console.error("[tuah] ILMU failed, using offline brain", e);
      answer = { ...(await offlineBrain(ctx, text)), brain: "offline", fellBack: true };
    }
  } else {
    answer = { ...(await offlineBrain(ctx, text)), brain: "offline" };
  }

  const base = { family_id: ctx.familyId, member_id: ctx.speaker.id, brain: answer.brain };
  await msgs.insert({ ...base, role: "user", text, tools_used: [] });
  await msgs.insert({ ...base, role: "assistant", text: answer.reply, tools_used: answer.tools });
  return answer;
}
