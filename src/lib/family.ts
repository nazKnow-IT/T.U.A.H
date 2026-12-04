import "server-only";
import { table } from "./db";
import { addMonths, myDate, myIso } from "./time";
import type { Appliance, Chore, Family, FamilyEvent, Member, PantryItem } from "./types";

/**
 * Phase 0: one demo family, created on first use. Phase 3 adds sign-in and one family per account.
 */
let seeding: Promise<Family> | null = null;

export async function getFamily(): Promise<Family> {
  const existing = (await table<Family>("families").list())[0];
  if (existing) return existing;
  seeding ??= seed().finally(() => (seeding = null));
  return seeding;
}

export async function getMembers(familyId: string): Promise<Member[]> {
  const order = ["admin", "member", "child"];
  return (await table<Member>("members").list({ family_id: familyId }, "created_at")).sort(
    (a, b) => order.indexOf(a.role) - order.indexOf(b.role),
  );
}

async function seed(): Promise<Family> {
  const family = await table<Family>("families").insert({
    name: "Keluarga Demo",
    district: "Petaling",
    state: "Selangor",
    prayer_zone: "SGR01",
  });
  const f = family.id;
  const people: [string, string, Member["role"], string][] = [
    ["Mak", "Mak", "admin", "#FF8A6B"],
    ["Ayah", "Ayah", "admin", "#4FD1C5"],
    ["Kakak", "Kakak", "member", "#8FB4FF"],
    ["Adik", "Adik", "child", "#A8E67E"],
    ["Tok", "Tok", "member", "#FFC56B"],
  ];
  const m: Record<string, Member> = {};
  for (const [name, nickname, role, avatar_color] of people) {
    m[name] = await table<Member>("members").insert({
      family_id: f, name, nickname, role, avatar_color, points: 0,
    });
  }

  const today = myDate();
  const chores: Partial<Chore>[] = [
    { title: "Sapu lantai ruang tamu", points: 10, repeat: "daily", assignee_id: m.Kakak.id },
    { title: "Buang sampah", points: 5, repeat: "daily", assignee_id: m.Adik.id },
    { title: "Lipat kain", points: 15, repeat: "weekly", assignee_id: m.Kakak.id, needs_photo: true },
    { title: "Siram pokok", points: 5, repeat: "daily", assignee_id: m.Tok.id },
    { title: "Cuci kereta", points: 20, repeat: "weekly", assignee_id: m.Ayah.id, needs_photo: true },
  ];
  for (const c of chores) {
    await table<Chore>("chores").insert({
      family_id: f, status: "todo", needs_photo: false, due_date: today, done_at: null, ...c,
    });
  }

  const pantry: [string, number, string, number, PantryItem["location"], number | null][] = [
    ["Beras", 5, "kg", 2, "almari", null],
    ["Telur", 4, "biji", 6, "peti_sejuk", 10],
    ["Santan", 1, "kotak", 2, "peti_sejuk", 1],
    ["Ayam", 2, "ekor", 1, "freezer", 20],
    ["Bawang merah", 10, "biji", 5, "almari", null],
    ["Minyak masak", 2, "botol", 1, "almari", null],
    ["Susu", 2, "kotak", 1, "peti_sejuk", 2],
    ["Kicap manis", 1, "botol", 0, "almari", null],
  ];
  for (const [name, qty, unit, low_at, location, days] of pantry) {
    await table<PantryItem>("pantry_items").insert({
      family_id: f, name, qty, unit, low_at, location,
      expires_on: days === null ? null : myDate(days),
    });
  }

  const appliances: Partial<Appliance>[] = [
    { name: "Aircond bilik utama", brand: "Daikin", room: "Bilik utama", bought_on: "2024-03-10",
      warranty_ends: "2027-03-10", service_every_months: 6, last_service: addMonths(today, -6) },
    { name: "Penapis air", brand: "Coway", room: "Dapur", bought_on: "2025-01-05",
      warranty_ends: "2026-01-05", service_every_months: 4, last_service: addMonths(today, -3) },
    { name: "Peti ais", brand: "Panasonic", room: "Dapur", bought_on: "2025-03-20",
      warranty_ends: "2027-03-20", service_every_months: null, last_service: null },
    { name: "Mesin basuh", brand: "Samsung", room: "Ampaian", bought_on: "2023-06-01",
      warranty_ends: "2026-06-01", service_every_months: 12, last_service: addMonths(today, -8) },
  ];
  for (const a of appliances) await table<Appliance>("appliances").insert({ family_id: f, ...a });

  const events: Partial<FamilyEvent>[] = [
    { title: "Kelas tuisyen Adik", starts_at: myIso(myDate(0), "15:00"), member_id: m.Adik.id, location: "Pusat tuisyen" },
    { title: "Temujanji klinik Tok", starts_at: myIso(myDate(1), "10:00"), member_id: m.Tok.id, location: "Klinik Kesihatan" },
    { title: "Kenduri rumah Mak Long", starts_at: myIso(myDate(2), "12:00"), member_id: null, location: "Shah Alam" },
  ];
  for (const e of events) await table<FamilyEvent>("events").insert({ family_id: f, created_by: m.Mak.id, ...e });

  return family;
}
