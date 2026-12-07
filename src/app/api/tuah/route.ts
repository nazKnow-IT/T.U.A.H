import { NextResponse } from "next/server";
import { z } from "zod";
import { askTuah, guardedContext } from "@/lib/ai/brain";

export const dynamic = "force-dynamic";

const Body = z.object({
  memberId: z.string().min(1),
  text: z.string().trim().max(500).default(""),
  // A photo for Tuah to look at: a resized JPEG/PNG/WebP data URL (about 3 MB at most).
  image: z.string().max(3_500_000).regex(/^data:image\/(jpeg|png|webp);base64,/).optional(),
}).refine((b) => b.text || b.image, { message: "Soalan kosong." });

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Soalan tidak sah." }, { status: 400 });
  const g = await guardedContext(parsed.data.memberId);
  if ("error" in g) return NextResponse.json({ error: g.error, needPin: g.needPin }, { status: g.status });
  const { text, image } = parsed.data;
  return NextResponse.json(await askTuah(g.ctx, text || "Apa dalam gambar ini? Terangkan.", image));
}
