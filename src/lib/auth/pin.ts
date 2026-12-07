import "server-only";
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { table } from "../db";
import type { Family, Member } from "../types";

/**
 * Family sign-in. Every member has their own 4–6 digit PIN (set by them the first time they
 * sign in; a parent can reset it). One person is signed in per device. The session cookie is
 * signed with that member's PIN hash, so changing or resetting a PIN signs them out everywhere.
 */

const COOKIE = "tuah_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days when "ingat saya"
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
  createHmac("sha256", pinHash).update(`member:${memberId}`).digest("base64url");

/** The member signed in on this device, if the cookie is valid. */
export async function sessionMember(members: Member[]): Promise<Member | null> {
  const [id, sig] = ((await cookies()).get(COOKIE)?.value ?? "").split(".");
  const m = members.find((x) => x.id === id);
  if (!m?.pin_hash || !sig) return null;
  const good = Buffer.from(sign(m.pin_hash, m.id));
  const got = Buffer.from(sig);
  return good.length === got.length && timingSafeEqual(good, got) ? m : null;
}

/** True when this speaker is the person signed in on this device. */
export async function speakerAllowed(_family: Family, speaker: Member): Promise<boolean> {
  return (await sessionMember([speaker]))?.id === speaker.id;
}

async function startSession(member: Member, pinHash: string, remember: boolean) {
  (await cookies()).set(COOKIE, `${member.id}.${sign(pinHash, member.id)}`, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/",
    ...(remember ? { maxAge: MAX_AGE } : {}),
  });
}

// Slow down guessing: five tries per member, then a one-minute wait.
const tries = new Map<string, { n: number; until: number }>();

/** Sign in with the member's PIN, or set it if they have none yet. */
export async function signIn(member: Member, pin: string, remember: boolean) {
  if (!PIN_RE.test(pin)) return { ok: false, error: "PIN mesti 4 hingga 6 nombor." };
  if (!member.pin_hash) {
    const pin_hash = hashPin(pin);
    await table<Member>("members").update(member.id, { pin_hash });
    await startSession(member, pin_hash, remember);
    return { ok: true, created: true };
  }
  const t = tries.get(member.id) ?? { n: 0, until: 0 };
  if (Date.now() < t.until) return { ok: false, error: "Terlalu banyak cubaan. Tunggu seminit." };
  if (!pinMatches(pin, member.pin_hash)) {
    t.n += 1;
    if (t.n >= 5) { t.n = 0; t.until = Date.now() + 60_000; }
    tries.set(member.id, t);
    return { ok: false, error: "PIN salah." };
  }
  tries.delete(member.id);
  await startSession(member, member.pin_hash, remember);
  return { ok: true };
}

export async function signOut() {
  (await cookies()).delete(COOKIE);
}

/** A signed-in parent clears someone's PIN; they set a new one at their next sign-in. */
export async function resetPin(actor: Member | null, target: Member) {
  if (actor?.role !== "admin") return { ok: false, error: "Hanya Mak atau Ayah boleh set semula PIN." };
  await table<Member>("members").update(target.id, { pin_hash: null });
  return { ok: true };
}
