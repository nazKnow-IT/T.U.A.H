import { NextResponse } from "next/server";
import { z } from "zod";
import { resetPin, sessionMember, signIn, signOut } from "@/lib/auth/pin";
import { getFamily, getMembers } from "@/lib/family";

export const dynamic = "force-dynamic";

async function everyone() {
  const family = await getFamily();
  return getMembers(family.id);
}

/** Who is signed in on this device (null if nobody). */
export async function GET() {
  const me = await sessionMember(await everyone());
  return NextResponse.json({ me: me?.id ?? null });
}

const SignIn = z.object({ memberId: z.string().min(1), pin: z.string().trim().max(6), remember: z.boolean().default(true) });

/** Sign in (or set your PIN the first time). */
export async function POST(req: Request) {
  const parsed = SignIn.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "PIN tidak sah." }, { status: 400 });
  const member = (await everyone()).find((m) => m.id === parsed.data.memberId);
  if (!member) return NextResponse.json({ error: "Ahli keluarga tidak dijumpai." }, { status: 404 });
  const result = await signIn(member, parsed.data.pin, parsed.data.remember);
  return NextResponse.json(result, { status: result.ok ? 200 : 403 });
}

/** Sign out on this device. */
export async function DELETE() {
  await signOut();
  return NextResponse.json({ ok: true });
}

const Reset = z.object({ target: z.string().min(1) });

/** A signed-in parent resets someone's PIN. */
export async function PATCH(req: Request) {
  const parsed = Reset.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Permintaan tidak sah." }, { status: 400 });
  const members = await everyone();
  const target = members.find((m) => m.id === parsed.data.target);
  if (!target) return NextResponse.json({ error: "Ahli keluarga tidak dijumpai." }, { status: 404 });
  const result = await resetPin(await sessionMember(members), target);
  return NextResponse.json(result, { status: result.ok ? 200 : 403 });
}
