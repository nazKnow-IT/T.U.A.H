import { NextResponse } from "next/server";
import { z } from "zod";
import { askTuah, guardedContext } from "@/lib/ai/brain";

export const dynamic = "force-dynamic";

const Body = z.object({
  memberId: z.string().min(1),
  text: z.string().trim().min(1).max(500),
});

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Soalan tidak sah." }, { status: 400 });
  const g = await guardedContext(parsed.data.memberId);
  if ("error" in g) return NextResponse.json({ error: g.error, needPin: g.needPin }, { status: g.status });
  return NextResponse.json(await askTuah(g.ctx, parsed.data.text));
}
