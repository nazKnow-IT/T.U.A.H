import { NextResponse } from "next/server";
import { guardedContext } from "@/lib/ai/brain";
import { table } from "@/lib/db";
import type { Message } from "@/lib/types";

export const dynamic = "force-dynamic";

/** How many saved messages the screen loads (25 questions and answers). */
const SHOWN = 50;

/**
 * A person's own conversation with Tuah. Each family member only ever gets their own: the
 * member id is checked against the signed-in session by guardedContext.
 */
export async function GET(req: Request) {
  const g = await guardedContext(new URL(req.url).searchParams.get("memberId") ?? "");
  if ("error" in g) return NextResponse.json({ error: g.error, needPin: g.needPin }, { status: g.status });
  const { ctx } = g;
  const rows = await table<Message>("messages").list({ family_id: ctx.familyId, member_id: ctx.speaker.id }, "created_at");
  return NextResponse.json({
    messages: rows.slice(-SHOWN).map(({ id, role, text, tools_used, created_at }) => ({ id, role, text, tools: tools_used, at: created_at })),
  });
}

/** "Padam sejarah": delete this person's saved conversation. */
export async function DELETE(req: Request) {
  const g = await guardedContext(new URL(req.url).searchParams.get("memberId") ?? "");
  if ("error" in g) return NextResponse.json({ error: g.error, needPin: g.needPin }, { status: g.status });
  const { ctx } = g;
  await table<Message>("messages").removeWhere({ family_id: ctx.familyId, member_id: ctx.speaker.id });
  return NextResponse.json({ ok: true });
}
