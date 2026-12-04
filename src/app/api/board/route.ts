import { NextResponse } from "next/server";
import { guardedContext } from "@/lib/ai/brain";
import { refreshRepeats } from "@/lib/ai/tools";
import { table } from "@/lib/db";
import { addMonths, daysUntil, myDate } from "@/lib/time";
import type { Appliance, Chore, FamilyEvent, PantryItem, Reminder, ShoppingItem } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Everything the skill screens show, in one read. */
export async function GET(req: Request) {
  const g = await guardedContext(new URL(req.url).searchParams.get("memberId") ?? "");
  if ("error" in g) return NextResponse.json({ error: g.error, needPin: g.needPin }, { status: g.status });
  const { ctx } = g;
  const f = { family_id: ctx.familyId };
  await refreshRepeats(ctx);

  const [chores, pantry, shopping, events, appliances, reminders] = await Promise.all([
    table<Chore>("chores").list(f, "created_at"),
    table<PantryItem>("pantry_items").list(f, "name"),
    table<ShoppingItem>("shopping_list").list({ ...f, bought: false }, "created_at"),
    table<FamilyEvent>("events").list(f, "starts_at"),
    table<Appliance>("appliances").list(f, "name"),
    table<Reminder>("reminders").list({ ...f, done: false }, "created_at"),
  ]);

  const today = myDate();
  return NextResponse.json({
    family: { name: ctx.family.name, district: ctx.family.district, state: ctx.family.state, zone: ctx.family.prayer_zone },
    speaker: { id: ctx.speaker.id, name: ctx.speaker.name, role: ctx.speaker.role },
    members: ctx.members.map(({ id, name, role, avatar_color, points }) => ({ id, name, role, avatar_color, points })),
    chores: chores.map(({ id, title, points, repeat, assignee_id, status, needs_photo, done_at, photo_note }) =>
      ({ id, title, points, repeat, assignee_id, status, needs_photo, done_at, photo_note: photo_note ?? null })),
    pantry: pantry.map((p) => ({
      id: p.id, name: p.name, qty: p.qty, unit: p.unit, low_at: p.low_at, location: p.location,
      expires_in: p.expires_on ? daysUntil(p.expires_on) : null,
    })),
    shopping: shopping.map(({ id, item, added_by }) => ({ id, item, added_by })),
    events: events
      .filter((e) => myDate(0, new Date(e.starts_at)) >= today)
      .map(({ id, title, starts_at, member_id, location }) => ({ id, title, starts_at, member_id, location })),
    appliances: appliances.map((a) => {
      const due = a.service_every_months ? addMonths(a.last_service ?? a.bought_on ?? today, a.service_every_months) : null;
      return {
        id: a.id, name: a.name, brand: a.brand, room: a.room,
        warranty_ends: a.warranty_ends, warranty_in: a.warranty_ends ? daysUntil(a.warranty_ends) : null,
        service_due: due, service_in: due ? daysUntil(due) : null, last_service: a.last_service,
      };
    }),
    reminders: reminders.map(({ id, title, due_at, member_id }) => ({ id, title, due_at, member_id })),
  });
}
