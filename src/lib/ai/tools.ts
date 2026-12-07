import "server-only";
import { table } from "../db";
import { forecast, headlines, nextPrayer, prayerTimes, warnings } from "../live";
import { findPlace } from "../places";
import { suggest } from "../recipes";
import { daysUntil, myDate, myIso, myLongDate, myTime, addMonths } from "../time";
import type {
  Announcement, Appliance, Chore, Family, FamilyEvent, Member, PantryItem, Purchase, Reminder, ShoppingItem,
} from "../types";

const rm = (n: number) => `RM${n.toFixed(2)}`;
const expiry = (days: number) =>
  days < 0 ? `sudah luput ${-days} hari lalu` : days === 0 ? "luput hari ini" : days === 1 ? "luput esok" : `luput dalam ${days} hari`;

/**
 * Tuah's tools. The same list is used by both brains:
 * - the offline brain picks a tool with simple Malay rules
 * - the ILMU brain gets TOOL_SPECS and picks tools itself (function calling)
 */

export type ToolContext = { familyId: string; family: Family; speaker: Member; members: Member[] };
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

/** Whether a member should see an announcement: everyone's, ones sent to them, ones they sent. */
export const forMe = (a: Announcement, memberId: string) =>
  !a.to_member || a.to_member === memberId || a.from_member === memberId;

/** Announcements from the last 7 days, newest first. */
export async function recentAnnouncements(familyId: string): Promise<Announcement[]> {
  const since = Date.now() - 7 * 86_400_000;
  return (await table<Announcement>("announcements").list({ family_id: familyId }, "created_at"))
    .map((a) => ({ ...a, read_by: Array.isArray(a.read_by) ? a.read_by : [] }))
    .filter((a) => Date.parse(a.created_at) >= since)
    .reverse();
}

/**
 * Daily chores come back the next day, weekly chores after 7 days. Run before reading chores.
 */
export async function refreshRepeats(ctx: ToolContext) {
  const today = myDate();
  const done = await table<Chore>("chores").list({ family_id: ctx.familyId, status: "done" });
  for (const c of done) {
    if (c.repeat === "none" || !c.done_at) continue;
    const doneDay = myDate(0, new Date(c.done_at));
    const back = c.repeat === "daily" ? doneDay < today : daysUntil(doneDay) <= -7;
    if (back) await table<Chore>("chores").update(c.id, { status: "todo", done_at: null, due_date: today, photo_note: null });
  }
}

/** Mark a chore done and give its points to the assignee (or whoever did it). */
export async function awardChore(ctx: ToolContext, chore: Chore, photoNote: string | null = null) {
  await table<Chore>("chores").update(chore.id, { status: "done", done_at: new Date().toISOString(), photo_note: photoNote });
  const doer = ctx.members.find((m) => m.id === (chore.assignee_id ?? ctx.speaker.id)) ?? ctx.speaker;
  const fresh = (await table<Member>("members").get(doer.id)) ?? doer;
  const updated = await table<Member>("members").update(doer.id, { points: fresh.points + chore.points });
  doer.points = updated.points;
  return { ok: true, tugas: chore.title, mata_dapat: chore.points, jumlah_mata: updated.points, siapa: doer.name };
}

const offline = (what: string) => ({ error: `Tak dapat dapatkan ${what} sekarang. Cuba sebentar lagi.` });

export const TOOLS: Record<string, ToolFn> = {
  async get_time() {
    return { tarikh: myLongDate(), masa: myTime() };
  },

  async get_today_summary(ctx) {
    const [chores, events, pantry, appliances, reminders, weather, prayer, news, notices] = await Promise.all([
      TOOLS.list_chores(ctx, {}), TOOLS.list_events(ctx, { days: 1 }),
      TOOLS.get_low_stock(ctx, {}), TOOLS.get_due_items(ctx, {}), TOOLS.list_reminders(ctx, {}),
      TOOLS.get_weather(ctx, { days: 1 }), TOOLS.get_prayer_times(ctx, {}),
      headlines().then((h) => h[0]?.title ?? null).catch(() => null),
      TOOLS.get_announcements(ctx, {}),
    ]);
    return {
      tarikh: myLongDate(), masa: myTime(), tugasan: chores, acara: events, stok_rendah: pantry,
      alat: appliances, peringatan: reminders, cuaca: weather, solat: prayer, berita_utama: news,
      pengumuman: notices,
    };
  },

  async send_announcement(ctx, args) {
    const text = str(args.text).slice(0, 280);
    if (!text) return { error: "Apa yang hendak diumumkan?" };
    const toName = str(args.to);
    const everyone = !toName || /^(semua|semua orang|keluarga|all|everyone)$/i.test(toName);
    const to = everyone ? null : findMember(ctx, toName);
    if (!everyone && !to) return { error: `Tak jumpa ahli keluarga bernama ${toName}.` };
    if (to?.id === ctx.speaker.id) return { error: "Itu untuk diri sendiri. Guna peringatan." };
    const a = await table<Announcement>("announcements").insert({
      family_id: ctx.familyId, from_member: ctx.speaker.id, to_member: to?.id ?? null, text, read_by: [ctx.speaker.id],
    });
    const kepada = to ? [to.name] : ctx.members.filter((m) => m.id !== ctx.speaker.id).map((m) => m.name);
    return { ok: true, pengumuman: a.text, kepada, peribadi: Boolean(to) };
  },

  async get_announcements(ctx) {
    const rows = await recentAnnouncements(ctx.familyId);
    return rows
      .filter((a) => forMe(a, ctx.speaker.id) && !a.read_by.includes(ctx.speaker.id))
      .map((a) => ({ dari: nameOf(ctx, a.from_member), untuk: a.to_member ? "awak sahaja" : "semua", pengumuman: a.text, bila: `${myLongDate(new Date(a.created_at))}, ${myTime(new Date(a.created_at))}` }));
  },

  async ack_announcements(ctx) {
    const rows = (await recentAnnouncements(ctx.familyId)).filter((a) => forMe(a, ctx.speaker.id) && !a.read_by.includes(ctx.speaker.id));
    for (const a of rows) await table<Announcement>("announcements").update(a.id, { read_by: [...a.read_by, ctx.speaker.id] });
    return { ok: true, dibaca: rows.length };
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
    await refreshRepeats(ctx);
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
    await refreshRepeats(ctx);
    const rows = await table<Chore>("chores").list({ family_id: ctx.familyId, status: "todo" });
    const mine = rows.filter((c) => c.assignee_id === ctx.speaker.id || c.assignee_id === null);
    const chore = bestMatch(mine, str(args.title), (c) => c.title) ?? bestMatch(rows, str(args.title), (c) => c.title);
    if (!chore) return { error: "Tak jumpa tugasan itu." };
    if (chore.needs_photo) return { perlu_gambar: true, tugas: chore.title, mesej: "Tugasan ini perlukan gambar bukti di skrin Tugasan." };
    return awardChore(ctx, chore);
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
        sebab: p.qty <= p.low_at ? "stok rendah" : expiry(daysUntil(p.expires_on!)),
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

  async mark_bought(ctx, args) {
    const rows = await table<ShoppingItem>("shopping_list").list({ family_id: ctx.familyId, bought: false });
    const want = (Array.isArray(args.items) ? args.items : [args.item]).map(str).filter(Boolean);
    const done: string[] = [];
    for (const w of want) {
      const hit = rows.find((r) => norm(r.item) === norm(w)) ?? bestMatch(rows, w, (r) => r.item);
      if (hit && !done.includes(hit.item)) {
        await table<ShoppingItem>("shopping_list").update(hit.id, { bought: true });
        done.push(hit.item);
      }
    }
    return done.length ? { ok: true, dibeli: done } : { error: "Tak jumpa barang itu dalam senarai." };
  },

  async set_pantry_qty(ctx, args) {
    const rows = await table<PantryItem>("pantry_items").list({ family_id: ctx.familyId });
    const name = str(args.item);
    const qty = Number(args.qty);
    if (!name || !Number.isFinite(qty) || qty < 0) return { error: "Nyatakan barang dan kuantiti." };
    const hit = rows.find((r) => norm(r.name) === norm(name)) ?? bestMatch(rows, name, (r) => r.name);
    if (!hit) {
      const p = await table<PantryItem>("pantry_items").insert({
        family_id: ctx.familyId, name: name.charAt(0).toUpperCase() + name.slice(1), qty,
        unit: str(args.unit) || "unit", low_at: 1, expires_on: null, location: "almari",
      });
      return { ok: true, barang: p.name, ada: `${p.qty} ${p.unit}`, baru: true };
    }
    const p = await table<PantryItem>("pantry_items").update(hit.id, { qty });
    return { ok: true, barang: p.name, ada: `${p.qty} ${p.unit}` };
  },

  /**
   * After a receipt scan, once the family has checked the list: add to pantry quantities (new
   * items are created) and tick bought items off the shopping list.
   */
  async restock(ctx, args) {
    const pantry = await table<PantryItem>("pantry_items").list({ family_id: ctx.familyId });
    const shopping = await table<ShoppingItem>("shopping_list").list({ family_id: ctx.familyId, bought: false });
    const items = (Array.isArray(args.items) ? args.items : []).slice(0, 40) as Args[];
    const added: string[] = [];
    for (const it of items) {
      const add = Math.min(99, Math.max(1, Math.round(Number(it.add) || 1)));
      const hit = pantry.find((p) => p.id === it.pantry_id)
        ?? pantry.find((p) => norm(p.name) === norm(str(it.name)));
      if (hit) {
        const p = await table<PantryItem>("pantry_items").update(hit.id, { qty: Number(hit.qty) + add });
        hit.qty = p.qty;
        added.push(`${p.name} +${add}`);
      } else {
        const name = str(it.name).slice(0, 40);
        if (!name) continue;
        const p = await table<PantryItem>("pantry_items").insert({
          family_id: ctx.familyId, name: name.charAt(0).toUpperCase() + name.slice(1), qty: add,
          unit: "unit", low_at: 1, expires_on: null, location: "almari",
        });
        pantry.push(p);
        added.push(`${p.name} +${add} (baru)`);
      }
    }
    const ids = new Set((Array.isArray(args.bought) ? args.bought : []).map(String));
    const bought: string[] = [];
    for (const s of shopping.filter((s) => ids.has(s.id))) {
      await table<ShoppingItem>("shopping_list").update(s.id, { bought: true });
      bought.push(s.item);
    }
    if (!added.length && !bought.length) return { error: "Tiada barang dipilih." };
    // The receipt's total goes to "Belanja bulanan".
    const p = (args.purchase ?? null) as Args | null;
    const total = Math.round((Number(p?.total) || 0) * 100) / 100;
    if (p && total > 0 && total < 100_000) {
      const date = /^\d{4}-\d{2}-\d{2}$/.test(str(p.date)) && daysUntil(str(p.date)) <= 0 && daysUntil(str(p.date)) > -60
        ? str(p.date) : myDate();
      await table<Purchase>("purchases").insert({
        family_id: ctx.familyId, shop: str(p.shop).slice(0, 60) || "Kedai", total, items: items.length,
        bought_on: date, member_id: ctx.speaker.id,
      });
    }
    return { ok: true, stok: added, dibeli: bought, belanja: total > 0 ? rm(total) : undefined };
  },

  /** Spending from scanned receipts: this month (or months back), by shop, against last month. */
  async get_spending(ctx, args) {
    const back = Math.min(Math.max(Math.round(Number(args.months_back) || 0), 0), 11);
    const rows = await table<Purchase>("purchases").list({ family_id: ctx.familyId }, "bought_on");
    const month = (offset: number) => {
      const [y, m] = myDate().split("-").map(Number);
      const d = new Date(Date.UTC(y, m - 1 - offset, 1));
      return d.toISOString().slice(0, 7);
    };
    const inMonth = (ym: string) => rows.filter((r) => r.bought_on.slice(0, 7) === ym);
    const now = inMonth(month(back));
    const before = inMonth(month(back + 1));
    const sum = (rs: Purchase[]) => Math.round(rs.reduce((a, r) => a + Number(r.total), 0) * 100) / 100;
    const shops = new Map<string, { total: number; count: number }>();
    for (const r of now) {
      const s = shops.get(r.shop) ?? { total: 0, count: 0 };
      shops.set(r.shop, { total: s.total + Number(r.total), count: s.count + 1 });
    }
    const label = new Intl.DateTimeFormat("ms-MY", { month: "long", year: "numeric", timeZone: "UTC" })
      .format(new Date(`${month(back)}-01T00:00:00Z`));
    return {
      bulan: label, jumlah: rm(sum(now)), bilangan_resit: now.length,
      bulan_lepas: before.length ? rm(sum(before)) : "tiada rekod (belum ada resit bulan lepas)",
      ikut_kedai: [...shops].sort((a, b) => b[1].total - a[1].total)
        .map(([kedai, v]) => ({ kedai, jumlah: rm(v.total), resit: v.count })),
      terkini: now.slice(-5).reverse().map((r) => ({ kedai: r.shop, tarikh: r.bought_on, jumlah: rm(Number(r.total)) })),
      nilai: { total: sum(now), last: sum(before) },
    };
  },

  async suggest_recipes(ctx, args) {
    const rows = await table<PantryItem>("pantry_items").list({ family_id: ctx.familyId });
    const inStock = rows.filter((p) => p.qty > 0).map((p) => p.name);
    return suggest(inStock, str(args.query)).slice(0, 3).map((r) => ({
      resipi: r.name, minit: r.minutes, bahan_ada: r.ada, bahan_tiada: r.tiada, langkah: r.steps,
    }));
  },

  async get_location(ctx) {
    return { kawasan: ctx.family.district, negeri: ctx.family.state, zon_solat: ctx.family.prayer_zone };
  },

  /** Any family member may change where the family lives; weather and prayer times follow. */
  async set_location(ctx, args) {
    const place = findPlace(str(args.place));
    if (!place) {
      return { error: `Tuah tak kenal "${str(args.place)}". Sebut nama daerah atau bandar, contohnya Petaling, Johor Bahru atau Kota Kinabalu.` };
    }
    const updated = await table<Family>("families").update(ctx.familyId, {
      district: place.name, state: place.state, prayer_zone: place.zone,
    });
    Object.assign(ctx.family, { district: place.name, state: place.state, prayer_zone: place.zone });
    return {
      ok: Boolean(updated), kawasan: place.name, negeri: place.state, zon_solat: place.zone,
      ditukar_oleh: ctx.speaker.name,
    };
  },

  async get_news(_ctx, args) {
    try {
      const n = Math.min(Math.max(Number(args.count ?? 6) || 6, 3), 10);
      const list = await headlines();
      return {
        nota: "Tajuk berita terkini Malaysia. Berita pertama ialah berita utama. Jangan reka butiran yang tiada dalam tajuk.",
        berita: list.slice(0, n).map((h) => ({ tajuk: h.title, sumber: h.source })),
      };
    } catch (e) {
      console.error("[news tool]", e);
      return offline("berita");
    }
  },

  async get_weather(ctx, args) {
    try {
      const [days, warn] = await Promise.all([forecast(ctx.family.district), warnings(ctx.family.state).catch(() => [])]);
      // At least 3 days, each labelled, so "esok" is never answered from today's forecast.
      const n = Math.min(Math.max(Number(args.days ?? 3) || 3, 3), 7);
      const label = (date: string) => ["hari ini", "esok", "lusa"][daysUntil(date)] ?? "";
      return {
        kawasan: ctx.family.district,
        ramalan: days.slice(0, n).map((d) => ({
          hari: label(d.date),
          tarikh: myLongDate(new Date(`${d.date}T12:00:00+08:00`)), pagi: d.morning, petang: d.afternoon,
          malam: d.night, ringkasan: d.summary, suhu: `${d.min}–${d.max}°C`,
        })),
        amaran: warn.slice(0, 3).map((w) => w.title),
      };
    } catch (e) {
      console.error("[weather]", e);
      return offline("ramalan cuaca");
    }
  },

  async get_prayer_times(ctx, args) {
    try {
      const ahead = Math.max(0, Math.min(6, Math.round(Number(args.days_from_today ?? 0) || 0)));
      const day = await prayerTimes(ctx.family.prayer_zone, ahead);
      const waktu = day.times.map((t) => `${t.name} ${t.time}`);
      const hari = ahead === 0 ? "hari ini" : ahead === 1 ? "esok" : ahead === 2 ? "lusa" : `${ahead} hari lagi`;
      const base = {
        zon: ctx.family.prayer_zone, hari, tarikh: myLongDate(new Date(`${day.date}T12:00:00+08:00`)),
        hijri: day.hijri, waktu,
      };
      if (ahead > 0) return base;
      const next = nextPrayer(day);
      let seterusnya = next ? `${next.name} pukul ${next.time}` : "";
      if (!next) {
        const esok = await prayerTimes(ctx.family.prayer_zone, 1);
        seterusnya = `Isyak sudah masuk. Subuh esok pukul ${esok.times.find((t) => t.key === "fajr")?.time}`;
      }
      return { ...base, seterusnya };
    } catch (e) {
      console.error("[solat]", e);
      return offline("waktu solat");
    }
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

  async complete_reminder(ctx, args) {
    const rows = await table<Reminder>("reminders").list({ family_id: ctx.familyId, done: false });
    const r = bestMatch(rows, str(args.title), (x) => x.title);
    if (!r) return { error: "Tak jumpa peringatan itu." };
    await table<Reminder>("reminders").update(r.id, { done: true });
    return { ok: true, peringatan: r.title };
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
  ["get_location", "Lokasi keluarga sekarang: daerah, negeri dan zon waktu solat.", obj({})],
  ["set_location", "Tukar lokasi keluarga (sesiapa dalam keluarga boleh). Cuaca dan waktu solat ikut lokasi baru.", obj({ place: s("Nama daerah atau bandar, contoh: Johor Bahru, Shah Alam, Ipoh") }, ["place"])],
  ["get_today_summary", "Ringkasan hari ini: tugasan, acara, stok rendah, alat perlu servis, peringatan, cuaca, waktu solat dan pengumuman keluarga yang belum dibaca.", obj({})],
  ["send_announcement", "Hantar pengumuman kepada semua ahli keluarga, atau pesanan peribadi kepada seorang ahli. Sesiapa boleh hantar. Guna bila diminta 'umumkan', 'beritahu semua', 'beritahu Adik supaya...', 'pesan kat Kakak...'.", obj({ text: s("Isi pesanan, ringkas, seperti diminta. Contoh: Basuh baju sebelum asar"), to: s("Nama ahli untuk pesanan peribadi. Kosongkan atau 'semua' untuk semua orang") }, ["text"])],
  ["get_announcements", "Pengumuman dan pesanan peribadi yang belum dibaca oleh orang yang bercakap.", obj({})],
  ["ack_announcements", "Tandakan semua pengumuman sudah dibaca (bila ahli kata 'baik', 'faham', 'ok noted' tentang pengumuman).", obj({})],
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
  ["complete_reminder", "Tandakan peringatan sudah selesai.", obj({ title: s("Peringatan seperti disebut") }, ["title"])],
  ["mark_bought", "Tandakan barang dalam senarai beli-belah sudah dibeli.", obj({ items: { type: "array", items: { type: "string" } } }, ["items"])],
  ["set_pantry_qty", "Kemas kini kuantiti barang dapur (atau tambah barang baru).", obj({ item: s("Nama barang"), qty: { type: "number" }, unit: s("Unit, contoh kg, biji, botol") }, ["item", "qty"])],
  ["suggest_recipes", "Cadangan resipi Malaysia berdasarkan barang dapur yang ada.", obj({ query: s("Nama masakan atau bahan, jika ada") })],
  ["get_spending", "Perbelanjaan dapur dari resit yang diimbas: jumlah bulan ini, ikut kedai, berbanding bulan lepas.", obj({ months_back: { type: "integer", description: "0 = bulan ini, 1 = bulan lepas" } })],
  ["get_news", "Berita utama Malaysia hari ini (tajuk terkini dari akhbar Malaysia). Guna bila ditanya berita, isu semasa atau apa yang berlaku di Malaysia.", obj({ count: { type: "integer", description: "Bilangan tajuk, 3 hingga 10, lalai 6" } })],
  ["get_weather", "Ramalan cuaca MET Malaysia untuk kawasan keluarga dan amaran semasa.", obj({ days: { type: "integer", description: "Bilangan hari, 1 hingga 7" } })],
  ["get_prayer_times", "Waktu solat (JAKIM e-Solat) untuk zon keluarga. Hari ini secara lalai, dengan waktu seterusnya. Untuk esok guna days_from_today 1, lusa 2.", obj({
    days_from_today: { type: "integer", description: "0 = hari ini, 1 = esok, 2 = lusa, paling banyak 6" },
  })],
].map(([name, description, parameters]) => ({ type: "function" as const, function: { name, description, parameters } }));
