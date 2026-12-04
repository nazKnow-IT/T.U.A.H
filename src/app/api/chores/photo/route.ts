import { NextResponse } from "next/server";
import { guardedContext } from "@/lib/ai/brain";
import { brainMode } from "@/lib/ai/config";
import { ilmuCheckPhoto } from "@/lib/ai/ilmu";
import { awardChore } from "@/lib/ai/tools";
import { table } from "@/lib/db";
import type { Chore } from "@/lib/types";

export const dynamic = "force-dynamic";
const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Photo proof for a chore. With ILMU, the photo is checked by AI before points are given.
 * Without the key, the photo is accepted. The photo itself is never stored.
 */
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const memberId = String(form?.get("memberId") ?? "");
  const choreId = String(form?.get("choreId") ?? "");
  const photo = form?.get("photo");
  if (!(photo instanceof Blob) || photo.size === 0 || !photo.type.startsWith("image/")) {
    return NextResponse.json({ error: "Tiada gambar." }, { status: 400 });
  }
  if (photo.size > MAX_BYTES) return NextResponse.json({ error: "Gambar terlalu besar (maks 5 MB)." }, { status: 413 });

  const g = await guardedContext(memberId);
  if ("error" in g) return NextResponse.json({ error: g.error, needPin: g.needPin }, { status: g.status });
  const { ctx } = g;

  const chore = await table<Chore>("chores").get(choreId);
  if (!chore || chore.family_id !== ctx.familyId) return NextResponse.json({ error: "Tugasan tidak dijumpai." }, { status: 404 });
  if (chore.status === "done") return NextResponse.json({ error: "Tugasan ini sudah siap." }, { status: 409 });

  if (brainMode() !== "ilmu") {
    const out = await awardChore(ctx, chore, "Gambar diterima. Semakan AI aktif bila ILMU dipasang.");
    return NextResponse.json({ ...out, checked: false, reason: "Gambar diterima." });
  }

  const dataUrl = `data:${photo.type};base64,${Buffer.from(await photo.arrayBuffer()).toString("base64")}`;
  try {
    const verdict = await ilmuCheckPhoto(chore.title, dataUrl);
    if (!verdict.pass) return NextResponse.json({ ok: false, checked: true, reason: verdict.reason }, { status: 422 });
    const out = await awardChore(ctx, chore, `Disemak AI: ${verdict.reason}`);
    return NextResponse.json({ ...out, checked: true, reason: verdict.reason });
  } catch (e) {
    console.error("[photo]", e);
    return NextResponse.json({ error: "Semakan gambar gagal. Cuba lagi." }, { status: 502 });
  }
}
