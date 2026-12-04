import "server-only";
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { table } from "../db";
import type { Family, Member } from "../types";

/**
 * Parent PIN. Mak and Ayah (role "admin") must unlock with a 4–6 digit PIN on each device before
 * Tuah acts for them. The first parent to open Tuah sets the PIN. The unlock cookie is signed with
 * the PIN hash, so changing the PIN signs every device out.
 */

const COOKIE = "tuah_parent";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days
export const PIN_RE = /^\d{4,6}$/;

function hashPin(pin: string, salt = randomBytes(16).toString("hex")) {
  return `${salt}:${scryptSync(pin, salt, 32).toString("hex")}`;
}

function pinMatches(pin: string, stored: string) {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const a = Buffer.from(hash, "hex");
  const b = scryptSync(pin, salt, 32);
  return a.length === b.length && timingSafeEqual(a, b);
}

const sign = (pinHash: string, memberId: string) =>
  createHmac("sha256", pinHash).update(`parent:${memberId}`).digest("base64url");

export const pinIsSet = (family: Family) => Boolean(family.parent_pin_hash);

/** Unlocked parents on this device (cookie holds one entry per parent). */
async function unlockedIds(family: Family): Promise<string[]> {
  if (!family.parent_pin_hash) return [];
  const raw = (await cookies()).get(COOKIE)?.value ?? "";
  return raw.split("~").flatMap((entry) => {
    const [id, sig] = entry.split(".");
    if (!id || !sig) return [];
    const good = Buffer.from(sign(family.parent_pin_hash!, id));
    const got = Buffer.from(sig);
    return good.length === got.length && timingSafeEqual(good, got) ? [id] : [];
  });
}

/** True when this speaker may act: non-parents always, parents only once unlocked. */
export async function speakerAllowed(family: Family, speaker: Member): Promise<boolean> {
  if (speaker.role !== "admin") return true;
  return (await unlockedIds(family)).includes(speaker.id);
}

async function remember(family: Family, memberId: string, pinHash: string) {
  const keep = (await unlockedIds(family)).filter((id) => id !== memberId);
  const value = [...keep, memberId].map((id) => `${id}.${sign(pinHash, id)}`).join("~");
  (await cookies()).set(COOKIE, value, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: MAX_AGE,
  });
}

/** First use: a parent sets the PIN (and is unlocked on this device). */
export async function setFirstPin(family: Family, speaker: Member, pin: string) {
  if (speaker.role !== "admin") return { ok: false, error: "Hanya Mak atau Ayah boleh tetapkan PIN." };
  if (family.parent_pin_hash) return { ok: false, error: "PIN sudah ditetapkan." };
  if (!PIN_RE.test(pin)) return { ok: false, error: "PIN mesti 4 hingga 6 nombor." };
  const parent_pin_hash = hashPin(pin);
  const updated = await table<Family>("families").update(family.id, { parent_pin_hash });
  await remember(updated, speaker.id, parent_pin_hash);
  return { ok: true };
}

// Slow down guessing: a few tries per parent, then a short wait.
const tries = new Map<string, { n: number; until: number }>();

export async function unlock(family: Family, speaker: Member, pin: string) {
  if (speaker.role !== "admin") return { ok: true };
  if (!family.parent_pin_hash) return { ok: false, error: "PIN belum ditetapkan." };
  const t = tries.get(speaker.id) ?? { n: 0, until: 0 };
  if (Date.now() < t.until) return { ok: false, error: "Terlalu banyak cubaan. Tunggu sebentar." };
  if (!PIN_RE.test(pin) || !pinMatches(pin, family.parent_pin_hash)) {
    t.n += 1;
    if (t.n >= 5) { t.n = 0; t.until = Date.now() + 60_000; }
    tries.set(speaker.id, t);
    return { ok: false, error: "PIN salah." };
  }
  tries.delete(speaker.id);
  await remember(family, speaker.id, family.parent_pin_hash);
  return { ok: true };
}

export async function lockAll() {
  (await cookies()).delete(COOKIE);
}
