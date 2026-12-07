import { NextResponse } from "next/server";
import { guardedContext } from "@/lib/ai/brain";
import { table } from "@/lib/db";
import type { Announcement, Chore, Message, Purchase } from "@/lib/types";

export const dynamic = "force-dynamic";

type Usage = { id: string; kind: string; created_at: string };
const DAYS = 7;
const myDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Kuala_Lumpur" });

/** How the family used Tuah in the last 7 days, counted from the saved records. */
export async function GET(req: Request) {
  const g = await guardedContext(new URL(req.url).searchParams.get("memberId") ?? "");
  if ("error" in g) return NextResponse.json({ error: g.error, needPin: g.needPin }, { status: g.status });
  const { ctx } = g;
  const since = Date.now() - DAYS * 86_400_000;
  const recent = <T extends { created_at: string }>(rows: T[]) => rows.filter((r) => Date.parse(r.created_at) >= since);

  const [messages, chores, notices, receipts, usage] = await Promise.all([
    table<Message>("messages").list({ family_id: ctx.familyId, role: "user" }).then(recent),
    table<Chore>("chores").list({ family_id: ctx.familyId, status: "done" }),
    table<Announcement>("announcements").list({ family_id: ctx.familyId }).then(recent),
    table<Purchase>("purchases").list({ family_id: ctx.familyId }).then(recent),
    table<Usage & { family_id?: string }>("ilmu_usage").list().then(recent),
  ]);
  const done = chores.filter((c) => c.done_at && Date.parse(c.done_at) >= since);

  const days = Array.from({ length: DAYS }, (_, i) => myDay(new Date(Date.now() - (DAYS - 1 - i) * 86_400_000).toISOString()));
  const perDay = days.map((d) => ({ day: d, count: messages.filter((m) => myDay(m.created_at) === d).length }));
  const people = ctx.members
    .map((m) => ({ name: m.name, color: m.avatar_color, count: messages.filter((x) => x.member_id === m.id).length }))
    .sort((a, b) => b.count - a.count);
  const reads = notices.reduce((n, a) => n + Math.max(0, (Array.isArray(a.read_by) ? a.read_by.length : 0) - 1), 0);
  const kinds = ["chat", "asr", "tts", "vision"].map((k) => ({ kind: k, count: usage.filter((u) => u.kind === k).length }));

  return NextResponse.json({
    days: DAYS,
    commands: messages.length,
    activeMembers: people.filter((p) => p.count > 0).length,
    totalMembers: ctx.members.length,
    choresDone: done.length,
    points: done.reduce((n, c) => n + c.points, 0),
    notices: notices.length,
    noticeReads: reads,
    receipts: receipts.length,
    spent: receipts.reduce((n, p) => n + Number(p.total), 0),
    perDay, people, ilmu: kinds,
  });
}
