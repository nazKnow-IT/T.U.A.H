import "server-only";
import { table } from "../db";
import { daysUntil, myDate, myIso, myLongDate, myTime, addMonths } from "../time";
import type {
  Appliance, Chore, FamilyEvent, Member, PantryItem, Reminder, ShoppingItem,
} from "../types";

/**
 * Tuah's tools. The same list is used by both brains:
 * - the offline brain picks a tool with simple Malay rules
 * - the ILMU brain gets TOOL_SPECS and picks tools itself (function calling)
 */

export type ToolContext = { familyId: string; speaker: Member; members: Member[] };
type Args = Record<string, unknown>;
type ToolFn = (ctx: ToolContext, args: Args) => Promise<unknown>;

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N} ]/gu, "").trim();

/** Find a family member by name or nickname ("saya"/"aku" = the speaker). */
export function findMember(ctx: ToolContext, name: string): Member | null {
  const n = norm(name);
  if (!n) return null;
  if (["saya", "aku", "sy", "me"].includes(n)) return ctx.speaker;
  return ctx.members.find((m) => norm(m.name) === n || norm(m.nickname) === n)
    ?? ctx.members.find((m) => n.includes(norm(m.name)))
    ?? null;
}

/** Best fuzzy match by shared words. */
export function bestMatch<T>(items: T[], text: string, key: (t: T) => string): T | null {
  const words = new Set(norm(text).split(/\s+/).filter((w) => w.length > 2));
  let best: T | null = null;
  let score = 0;
  for (const it of items) {
    const s = norm(key(it)).split(/\s+/).filter((w) => words.has(w)).length;
    if (s > score) { score = s; best = it; }
  }
  return best;
}

const nameOf = (ctx: ToolContext, id: string | null) =>
  ctx.members.find((m) => m.id === id)?.name ?? "semua";

function serviceDue(a: Appliance): string | null {
  if (!a.service_every_months) return null;
  return addMonths(a.last_service ?? a.bought_on ?? myDate(), a.service_every_months);
}

export const TOOLS: Record<string, ToolFn> = {
  async get_time() {
    return { tarikh: myLongDate(), masa: myTime() };
  },

  async get_today_summary(ctx) {
    const [chores, events, pantry, appliances] = await Promise.all([
      TOOLS.list_chores(ctx, {}), TOOLS.list_events(ctx, { days: 1 }),
      TOOLS.get_low_stock(ctx, {}), TOOLS.get_due_items(ctx, {}),
    ]);
    return { tarikh: myLongDate(), masa: myTime(), tugasan: chores, acara: events, stok_rendah: pantry, alat: appliances };
  },

  async list_events(ctx, args) {
    const start = Math.max(0, Number(args.start_in_days ?? 0) || 0);
    const days = Number(args.days ?? 7) || 7;
    // Today: only what is still coming. Later days: the whole day.
    const from = start === 0 ? Date.now() : Date.parse(myIso(myDate(start), "00:00"));
    const to = Date.parse(myIso(myDate(start + days), "00:00"));
    const rows = (await table<FamilyEvent>("events").list({ family_id: ctx.familyId }, "starts_at"))
      .filter((e) => { const t = Date.parse(e.starts_at); return t >= from && t < to; });
    return rows.map((e) => ({
      tajuk: e.title,
      bila: `${myLongDate(new Date(e.starts_at))}, ${myTime(new Date(e.starts_at))}`,
      siapa: nameOf(ctx, e.member_id),
      tempat: e.location,
    }));
  },

  async add_event(ctx, args) {
    const title = str(args.title);
    const date = str(args.date) || myDate(1);
    if (!title) return { error: "Tajuk acara diperlukan." };
    const who = args.member ? findMember(ctx, str(args.member)) : null;
    const e = await table<FamilyEvent>("events").insert({
      family_id: ctx.familyId, title, starts_at: myIso(date, str(args.time) || "09:00"),
      member_id: who?.id ?? null, location: str(args.location) || null, created_by: ctx.speaker.id,
    });
    return { ok: true, tajuk: e.title, bila: `${myLongDate(new Date(e.starts_at))}, ${myTime(new Date(e.starts_at))}` };
  },

  async list_chores(ctx, args) {
    const who = args.member ? findMember(ctx, str(args.member)) : null;
    const rows = await table<Chore>("chores").list({ family_id: ctx.familyId, status: "todo" });
    return rows
      .filter((c) => !who || c.assignee_id === who.id)
      .map((c) => ({ tugas: c.title, untuk: nameOf(ctx, c.assignee_id), mata: c.points, perlu_gambar: c.needs_photo }));
  },

  async add_chore(ctx, args) {
    if (ctx.speaker.role === "child") return { error: "Hanya Mak atau Ayah boleh tambah tugasan." };
    const title = str(args.title);
    if (!title) return { error: "Nama tugasan diperlukan." };
    const who = args.member ? findMember(ctx, str(args.member)) : null;
    const c = await table<Chore>("chores").insert({
      family_id: ctx.familyId, title, points: Number(args.points) || 10, repeat: "none",
      assignee_id: who?.id ?? null, due_date: myDate(), status: "todo", needs_photo: false, done_at: null,
    });
    return { ok: true, tugas: c.title, untuk: nameOf(ctx, c.assignee_id), mata: c.points };
  },

  async complete_chore(ctx, args) {
    const rows = await table<Chore>("chores").list({ family_id: ctx.familyId, status: "todo" });
    const mine = rows.filter((c) => c.assignee_id === ctx.speaker.id || c.assignee_id === null);
    const chore = bestMatch(mine, str(args.title), (c) => c.title) ?? bestMatch(rows, str(args.title), (c) => c.title);
    if (!chore) return { error: "Tak jumpa tugasan itu." };
    if (chore.needs_photo) return { perlu_gambar: true, tugas: chore.title, mesej: "Tugasan ini perlukan gambar bukti." };
    await table<Chore>("chores").update(chore.id, { status: "done", done_at: new Date().toISOString() });
    const doer = ctx.members.find((m) => m.id === (chore.assignee_id ?? ctx.speaker.id)) ?? ctx.speaker;
    const updated = await table<Member>("members").update(doer.id, { points: doer.points + chore.points });
    doer.points = updated.points;
    return { ok: true, tugas: chore.title, mata_dapat: chore.points, jumlah_mata: updated.points, siapa: doer.name };
  },

  async get_leaderboard(ctx) {
    return [...ctx.members].sort((a, b) => b.points - a.points).map((m) => ({ nama: m.name, mata: m.points }));
  },

  async get_pantry(ctx) {
    const rows = await table<PantryItem>("pantry_items").list({ family_id: ctx.familyId }, "name");
    return rows.map((p) => ({
      barang: p.name, ada: `${p.qty} ${p.unit}`, rendah: p.qty <= p.low_at,
      luput_dalam_hari: p.expires_on ? daysUntil(p.expires_on) : null,
    }));
  },

  async get_low_stock(ctx) {
    const rows = await table<PantryItem>("pantry_items").list({ family_id: ctx.familyId }, "name");
    return rows
      .filter((p) => p.qty <= p.low_at || (p.expires_on && daysUntil(p.expires_on) <= 2))
      .map((p) => ({
        barang: p.name, ada: `${p.qty} ${p.unit}`,
        sebab: p.qty <= p.low_at ? "stok rendah" : `luput dalam ${daysUntil(p.expires_on!)} hari`,
      }));
  },

  async add_to_shopping_list(ctx, args) {
    const items = (Array.isArray(args.items) ? args.items : [args.item]).map(str).filter(Boolean);
    if (!items.length) return { error: "Barang apa nak dibeli?" };
    const existing = await table<ShoppingItem>("shopping_list").list({ family_id: ctx.familyId, bought: false });
    const added: string[] = [];
    for (const item of items) {
      if (existing.some((e) => norm(e.item) === norm(item))) continue;
      await table<ShoppingItem>("shopping_list").insert({
        family_id: ctx.familyId, item, qty: null, added_by: ctx.speaker.id, bought: false,
      });
      added.push(item);
    }
    return { ok: true, ditambah: added, sudah_ada: items.filter((i) => !added.includes(i)) };
  },

  async get_shopping_list(ctx) {
    const rows = await table<ShoppingItem>("shopping_list").list({ family_id: ctx.familyId, bought: false }, "created_at");
    return rows.map((r) => ({ barang: r.item, oleh: nameOf(ctx, r.added_by) }));
  },

  async list_appliances(ctx) {
    const rows = await table<Appliance>("appliances").list({ family_id: ctx.familyId }, "name");
    return rows.map((a) => {
      const due = serviceDue(a);
      return {
        alat: a.name, jenama: a.brand, bilik: a.room,
        waranti_tamat: a.warranty_ends, waranti_hari_lagi: a.warranty_ends ? daysUntil(a.warranty_ends) : null,
        servis_seterusnya: due, servis_hari_lagi: due ? daysUntil(due) : null,
      };
    });
  },

  async get_due_items(ctx) {
    const all = (await TOOLS.list_appliances(ctx, {})) as ApplianceView[];
    return all.filter((a) =>
      (a.servis_hari_lagi !== null && a.servis_hari_lagi <= 14) ||
      (a.waranti_hari_lagi !== null && a.waranti_hari_lagi >= 0 && a.waranti_hari_lagi <= 30));
  },

  async log_service(ctx, args) {
    const rows = await table<Appliance>("appliances").list({ family_id: ctx.familyId });
    const a = bestMatch(rows, str(args.appliance), (x) => `${x.name} ${x.brand ?? ""}`);
    if (!a) return { error: "Tak jumpa alat itu." };
    await table<Appliance>("appliances").update(a.id, { last_service: myDate() });
    return { ok: true, alat: a.name, servis_seterusnya: a.service_every_months ? addMonths(myDate(), a.service_every_months) : null };
  },

  async set_reminder(ctx, args) {
    const title = str(args.title);
    if (!title) return { error: "Nak diingatkan tentang apa?" };
    const who = args.member ? findMember(ctx, str(args.member)) : ctx.speaker;
    const date = str(args.date);
    const r = await table<Reminder>("reminders").insert({
      family_id: ctx.familyId, title, member_id: who?.id ?? ctx.speaker.id, done: false,
      due_at: date ? myIso(date, str(args.time) || "09:00") : null,
    });
    return { ok: true, peringatan: r.title, untuk: nameOf(ctx, r.member_id) };
  },

  async list_reminders(ctx) {
    const rows = await table<Reminder>("reminders").list({ family_id: ctx.familyId, done: false }, "created_at");
    return rows.map((r) => ({ peringatan: r.title, untuk: nameOf(ctx, r.member_id) }));
  },
};

type ApplianceView = {
  alat: string; jenama: string | null; bilik: string | null; waranti_tamat: string | null;
  waranti_hari_lagi: number | null; servis_seterusnya: string | null; servis_hari_lagi: number | null;
};

export async function runTool(ctx: ToolContext, name: string, args: Args) {
  const fn = TOOLS[name];
  if (!fn) return { error: `Tool tidak wujud: ${name}` };
  try {
    return await fn(ctx, args ?? {});
  } catch (e) {
    console.error(`[tool ${name}]`, e);
    return { error: "Ralat semasa menjalankan tool." };
  }
}

// ---------- Specs for the ILMU model (OpenAI function-calling format) ----------
const obj = (properties: Record<string, unknown>, required: string[] = []) =>
  ({ type: "object", properties, required, additionalProperties: false });
const s = (description: string) => ({ type: "string", description });

export const TOOL_SPECS = [
  ["get_time", "Tarikh dan masa sekarang di Malaysia.", obj({})],
  ["get_today_summary", "Ringkasan hari ini: tugasan, acara, stok rendah, alat perlu servis.", obj({})],
  ["list_events", "Senarai acara keluarga dalam beberapa hari akan datang.", obj({ start_in_days: { type: "integer", description: "Mula dari berapa hari lagi: 0 = hari ini, 1 = esok" }, days: { type: "integer", description: "Bilangan hari, lalai 7" } })],
  ["add_event", "Tambah acara ke kalendar keluarga.", obj({ title: s("Tajuk"), date: s("YYYY-MM-DD"), time: s("HH:MM 24 jam"), member: s("Nama ahli, jika untuk seorang"), location: s("Tempat") }, ["title", "date"])],
  ["list_chores", "Tugasan rumah yang belum siap. Boleh tapis ikut ahli.", obj({ member: s("Nama ahli atau 'saya'") })],
  ["add_chore", "Tambah tugasan rumah (Mak/Ayah sahaja).", obj({ title: s("Nama tugasan"), member: s("Untuk siapa"), points: { type: "integer" } }, ["title"])],
  ["complete_chore", "Tandakan tugasan siap dan beri mata.", obj({ title: s("Nama tugasan seperti disebut") }, ["title"])],
  ["get_leaderboard", "Kedudukan mata tugasan ahli keluarga.", obj({})],
  ["get_pantry", "Semua barang dapur, kuantiti dan tarikh luput.", obj({})],
  ["get_low_stock", "Barang dapur yang hampir habis atau hampir luput.", obj({})],
  ["add_to_shopping_list", "Tambah barang ke senarai beli-belah.", obj({ items: { type: "array", items: { type: "string" } } }, ["items"])],
  ["get_shopping_list", "Senarai beli-belah semasa.", obj({})],
  ["list_appliances", "Semua peralatan rumah, waranti dan jadual servis.", obj({})],
  ["get_due_items", "Peralatan yang perlu servis tidak lama lagi atau waranti hampir tamat.", obj({})],
  ["log_service", "Rekod peralatan sudah diservis hari ini.", obj({ appliance: s("Nama alat") }, ["appliance"])],
  ["set_reminder", "Simpan peringatan.", obj({ title: s("Apa perlu diingat"), date: s("YYYY-MM-DD"), time: s("HH:MM"), member: s("Untuk siapa") }, ["title"])],
  ["list_reminders", "Senarai peringatan yang belum selesai.", obj({})],
].map(([name, description, parameters]) => ({ type: "function" as const, function: { name, description, parameters } }));
