import { NextResponse } from "next/server";
import { z } from "zod";
import { askTuah, contextFor } from "@/lib/ai/brain";

export const dynamic = "force-dynamic";

const Body = z.object({
  memberId: z.string().min(1),
  text: z.string().trim().min(1).max(500),
});

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Soalan tidak sah." }, { status: 400 });
  const ctx = await contextFor(parsed.data.memberId);
  if (!ctx) return NextResponse.json({ error: "Ahli keluarga tidak dijumpai." }, { status: 404 });
  return NextResponse.json(await askTuah(ctx, parsed.data.text));
}
