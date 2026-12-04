import "server-only";
import { table } from "../db";
import { getFamily, getMembers } from "../family";
import type { Message } from "../types";
import { brainMode, type BrainMode } from "./config";
import { ilmuBrain } from "./ilmu";
import { offlineBrain } from "./offline";
import type { ToolContext } from "./tools";

export type TuahAnswer = { reply: string; tools: string[]; brain: BrainMode; fellBack?: boolean };

export async function contextFor(memberId: string): Promise<ToolContext | null> {
  const family = await getFamily();
  const members = await getMembers(family.id);
  const speaker = members.find((m) => m.id === memberId);
  return speaker ? { familyId: family.id, speaker, members } : null;
}

/** One turn: question in, short spoken answer out. Saves text only, never audio. */
export async function askTuah(ctx: ToolContext, text: string): Promise<TuahAnswer> {
  const msgs = table<Message>("messages");
  const history = (await msgs.list({ family_id: ctx.familyId, member_id: ctx.speaker.id }, "created_at"))
    .slice(-8)
    .map((m) => ({ role: m.role, text: m.text }));

  let answer: TuahAnswer;
  if (brainMode() === "ilmu") {
    try {
      answer = { ...(await ilmuBrain(ctx, text, history)), brain: "ilmu" };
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
