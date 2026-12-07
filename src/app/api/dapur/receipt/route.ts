import { NextResponse } from "next/server";
import { guardedContext } from "@/lib/ai/brain";
import { brainMode } from "@/lib/ai/config";
import { ilmuReadReceipt } from "@/lib/ai/ilmu";
import { overDailyLimit } from "@/lib/ai/usage";
import { table } from "@/lib/db";
import type { PantryItem, ShoppingItem } from "@/lib/types";

export const dynamic = "force-dynamic";
const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Receipt scan: ILMU Vision reads a grocery receipt and matches each item to the pantry and the
 * shopping list. Returns a list for the family to check; nothing is saved until they confirm
 * (the "restock" tool). The photo itself is never stored.
 */
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const memberId = String(form?.get("memberId") ?? "");
  const photo = form?.get("photo");
  if (!(photo instanceof Blob) || photo.size === 0 || !photo.type.startsWith("image/")) {
    return NextResponse.json({ error: "Tiada gambar resit." }, { status: 400 });
  }
  if (photo.size > MAX_BYTES) return NextResponse.json({ error: "Gambar terlalu besar (maks 5 MB)." }, { status: 413 });

  const g = await guardedContext(memberId);
  if ("error" in g) return NextResponse.json({ error: g.error, needPin: g.needPin }, { status: g.status });
  const { ctx } = g;

  if (brainMode() !== "ilmu" || (await overDailyLimit())) {
    return NextResponse.json({ error: "Imbas resit perlukan ILMU. Tambah barang secara manual buat masa ini." }, { status: 503 });
  }

  const [pantry, shopping] = await Promise.all([
    table<PantryItem>("pantry_items").list({ family_id: ctx.familyId }),
    table<ShoppingItem>("shopping_list").list({ family_id: ctx.familyId, bought: false }),
  ]);
  const dataUrl = `data:${photo.type};base64,${Buffer.from(await photo.arrayBuffer()).toString("base64")}`;
  try {
    const read = await ilmuReadReceipt(dataUrl, pantry.map((p) => ({ name: p.name, unit: p.unit })), shopping.map((s) => s.item));
    if (!read.items.length) {
      return NextResponse.json({ error: "Tuah tak dapat baca barang pada resit ini. Cuba gambar yang lebih dekat dan terang." }, { status: 422 });
    }
    const items = read.items.map((r) => {
      // The model's match first; if it missed, the same name, or a pantry/list name inside the
      // receipt line ("SANTAN KARA 200ML" → Santan). Never create a duplicate of a pantry item.
      const n = r.name.toLowerCase();
      const words = ` ${r.line.toLowerCase()} ${n} `;
      const p = (r.pantry ? pantry.find((x) => x.name === r.pantry) : undefined)
        ?? pantry.find((x) => x.name.toLowerCase() === n)
        ?? pantry.find((x) => words.includes(` ${x.name.toLowerCase()} `));
      const s = (r.list ? shopping.find((x) => x.item === r.list) : undefined)
        ?? shopping.find((x) => x.item.toLowerCase() === n || words.includes(` ${x.item.toLowerCase()} `));
      return {
        line: r.line, name: p?.name ?? r.name, qty: r.qty,
        pantry: p ? { id: p.id, name: p.name, qty: p.qty, unit: p.unit } : null,
        shopping: s ? { id: s.id, item: s.item } : null,
      };
    });
    return NextResponse.json({ shop: read.shop, total: read.total, date: read.date, items });
  } catch (e) {
    console.error("[receipt]", e);
    return NextResponse.json({ error: "Imbasan resit gagal. Cuba lagi." }, { status: 502 });
  }
}
