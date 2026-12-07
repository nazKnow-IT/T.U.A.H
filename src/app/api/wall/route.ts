import { NextResponse } from "next/server";
import { guardedContext } from "@/lib/ai/brain";
import { brainMode } from "@/lib/ai/config";
import { ilmuKnowledgeBrief, ilmuRecipeBrief, ilmuWallTopic, type WallTopic } from "@/lib/ai/ilmu";
import { table } from "@/lib/db";
import { wikiFind } from "@/lib/live";
import { hasIngredient, RECIPES, suggest } from "@/lib/recipes";
import type { PantryItem } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const RECIPE_RE = /\b(resipi|masak|memasak|masakan|cara buat|recipe|cook)\b/;

/**
 * The JARVIS wall for a recipe or a general question. Recipe panels use Tuah's own recipes and
 * the family's real pantry; knowledge panels use the Wikipedia summary plus ILMU's explanation.
 */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const g = await guardedContext(params.get("memberId") ?? "");
  if ("error" in g) return NextResponse.json({ error: g.error, needPin: g.needPin }, { status: g.status });
  const { ctx } = g;
  const q = (params.get("q") ?? "").trim().slice(0, 200);
  if (!q) return NextResponse.json({ error: "Tiada soalan." }, { status: 400 });
  const ilmu = brainMode() === "ilmu";

  try {
    const bare = q.replace(/\b(resipi|cara (nak )?(buat|masak)|macam mana (nak )?masak|apa itu|apakah|what is|terangkan)\b/gi, "").replace(/[?.!]/g, "").trim() || q;
    const topic: WallTopic = ilmu
      ? await ilmuWallTopic(q).catch(() => ({ jenis: "ilmu" as const, topik: bare, wiki_ms: bare, wiki_en: bare }))
      : { jenis: RECIPE_RE.test(q.toLowerCase()) ? "resipi" : "ilmu", topik: bare, wiki_ms: bare, wiki_en: bare };
    const kind = params.get("kind") === "recipe" || topic.jenis === "resipi" ? "recipe" : "knowledge";
    const name = topic.topik || bare;

    if (kind === "recipe") {
      const pantry = await table<PantryItem>("pantry_items").list({ family_id: ctx.familyId });
      const inStock = pantry.filter((p) => p.qty > 0).map((p) => p.name);
      const local = suggest(inStock, name).find((r) => r.named);
      const [brief, wiki] = await Promise.all([
        ilmu ? ilmuRecipeBrief(local?.name ?? name, Boolean(local)).catch(() => null) : Promise.resolve(null),
        wikiFind(local?.name ?? name, "", name).catch(() => null),
      ]);
      const bahan = local?.ingredients ?? brief?.bahan ?? [];
      const ada = bahan.filter((i) => hasIngredient(inStock, i));
      const related = RECIPES
        .filter((r) => r.name !== local?.name)
        .map((r) => ({ name: r.name, shared: r.ingredients.filter((i) => bahan.includes(i)).length, have: r.ingredients.filter((i) => hasIngredient(inStock, i)).length / r.ingredients.length }))
        .filter((r) => r.shared >= 2)
        .sort((a, b) => b.shared - a.shared || b.have - a.have)
        .slice(0, 4)
        .map((r) => ({ name: r.name, pct: Math.round(r.have * 100) }));
      return NextResponse.json({
        kind, title: local?.name ?? name, fromTuah: Boolean(local),
        minutes: local?.minutes ?? brief?.minit ?? null,
        ingredients: bahan.map((i) => ({ name: i, have: ada.includes(i) })),
        steps: local?.steps ?? brief?.langkah ?? [],
        about: brief?.tentang || wiki?.extract.split(". ").slice(0, 2).join(". ") || "",
        tips: brief?.tip ?? [],
        image: wiki?.image ?? null, wikiUrl: wiki?.url ?? null,
        related,
      });
    }

    const wiki = await wikiFind(topic.wiki_ms || name, topic.wiki_en || name, name).catch(() => null);
    const brief = ilmu ? await ilmuKnowledgeBrief(q, name, wiki?.extract ?? "").catch((e) => {
      console.error("[wall brief]", e);
      return null;
    }) : null;
    return NextResponse.json({
      kind, title: wiki?.title ?? name,
      wiki: wiki ? { extract: wiki.extract, image: wiki.image, url: wiki.url, lang: wiki.lang } : null,
      brief,
    });
  } catch (e) {
    console.error("[wall]", e);
    return NextResponse.json({ error: "Tak dapat buka paparan sekarang. Cuba sebentar lagi." }, { status: 502 });
  }
}
