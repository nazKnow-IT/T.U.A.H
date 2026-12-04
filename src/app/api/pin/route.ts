import { NextResponse } from "next/server";
import { z } from "zod";
import { lockAll, pinIsSet, setFirstPin, speakerAllowed, unlock } from "@/lib/auth/pin";
import { getFamily, getMembers } from "@/lib/family";

export const dynamic = "force-dynamic";

async function who(memberId: string | null) {
  const family = await getFamily();
  const speaker = (await getMembers(family.id)).find((m) => m.id === memberId) ?? null;
  return { family, speaker };
}

/** Does this member need the PIN, and is the PIN set yet? */
export async function GET(req: Request) {
  const { family, speaker } = await who(new URL(req.url).searchParams.get("memberId"));
  if (!speaker) return NextResponse.json({ error: "Ahli keluarga tidak dijumpai." }, { status: 404 });
  return NextResponse.json({
    parent: speaker.role === "admin",
    pinSet: pinIsSet(family),
    unlocked: await speakerAllowed(family, speaker),
  });
}

const Body = z.object({ memberId: z.string().min(1), pin: z.string().trim().max(6) });

/** Set the PIN the first time, otherwise unlock this parent on this device. */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "PIN tidak sah." }, { status: 400 });
  const { family, speaker } = await who(parsed.data.memberId);
  if (!speaker) return NextResponse.json({ error: "Ahli keluarga tidak dijumpai." }, { status: 404 });
  const result = pinIsSet(family)
    ? await unlock(family, speaker, parsed.data.pin)
    : await setFirstPin(family, speaker, parsed.data.pin);
  return NextResponse.json(result, { status: result.ok ? 200 : 403 });
}

/** Lock every parent on this device. */
export async function DELETE() {
  await lockAll();
  return NextResponse.json({ ok: true });
}
