import { NextResponse } from "next/server";
import { z } from "zod";
import { guardedContext } from "@/lib/ai/brain";
import { forMe, recentAnnouncements, runTool } from "@/lib/ai/tools";
import { table } from "@/lib/db";
import type { Announcement } from "@/lib/types";

export const dynamic = "force-dynamic";

/** This week's announcements and personal messages for the signed-in person, with read receipts on their own. */
export async function GET(req: Request) {
  const g = await guardedContext(new URL(req.url).searchParams.get("memberId") ?? "");
  if ("error" in g) return NextResponse.json({ error: g.error, needPin: g.needPin }, { status: g.status });
  const { ctx } = g;
  const nameOf = (id: string | null) => ctx.members.find((m) => m.id === id)?.name ?? "Keluarga";
  const rows = (await recentAnnouncements(ctx.familyId)).filter((a) => forMe(a, ctx.speaker.id));
  return NextResponse.json({
    canSend: true,
    members: ctx.members.filter((m) => m.id !== ctx.speaker.id).map((m) => m.name),
    items: rows.slice(0, 6).map((a) => {
      const others = ctx.members.filter((m) => m.id !== a.from_member && (!a.to_member || m.id === a.to_member));
      return {
        id: a.id, text: a.text, from: nameOf(a.from_member), at: a.created_at,
        to: a.to_member ? nameOf(a.to_member) : null,
        mine: a.from_member === ctx.speaker.id,
        unread: !a.read_by.includes(ctx.speaker.id),
        readBy: others.filter((m) => a.read_by.includes(m.id)).map((m) => m.name),
        waiting: others.filter((m) => !a.read_by.includes(m.id)).map((m) => m.name),
      };
    }),
  });
}

const Send = z.object({ memberId: z.string().min(1), text: z.string().trim().min(1).max(280), to: z.string().max(40).optional() });

/** Anyone sends an announcement to everyone, or a personal message to one member. */
export async function POST(req: Request) {
  const parsed = Send.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Tulis pengumuman dahulu." }, { status: 400 });
  const g = await guardedContext(parsed.data.memberId);
  if ("error" in g) return NextResponse.json({ error: g.error, needPin: g.needPin }, { status: g.status });
  const out = (await runTool(g.ctx, "send_announcement", { text: parsed.data.text, to: parsed.data.to ?? "" })) as Record<string, unknown>;
  return NextResponse.json(out, { status: out.error ? 422 : 200 });
}

const Ack = z.object({ memberId: z.string().min(1), id: z.string().min(1) });

/** "Baik, faham": mark one announcement read by the signed-in person. */
export async function PATCH(req: Request) {
  const parsed = Ack.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Permintaan tidak sah." }, { status: 400 });
  const g = await guardedContext(parsed.data.memberId);
  if ("error" in g) return NextResponse.json({ error: g.error, needPin: g.needPin }, { status: g.status });
  const t = table<Announcement>("announcements");
  const a = await t.get(parsed.data.id);
  if (!a || a.family_id !== g.ctx.familyId || !forMe(a, g.ctx.speaker.id)) return NextResponse.json({ error: "Tiada pengumuman itu." }, { status: 404 });
  const read = Array.isArray(a.read_by) ? a.read_by : [];
  if (!read.includes(g.ctx.speaker.id)) await t.update(a.id, { read_by: [...read, g.ctx.speaker.id] });
  return NextResponse.json({ ok: true });
}
