import { NextResponse } from "next/server";
import { guardedContext } from "@/lib/ai/brain";
import { brainMode } from "@/lib/ai/config";
import { ilmuNewsBrief, ilmuNewsQuery, type NewsBrief } from "@/lib/ai/ilmu";
import { headlines, searchNews, type Headline } from "@/lib/live";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const STOP = new Set(["di", "ke", "dan", "yang", "untuk", "dalam", "pada", "dari", "ini", "itu", "akan", "tidak", "dengan", "oleh", "kepada", "gesa", "dakwa", "kata", "ini,"]);

/** Without ILMU: the first few meaningful words of the headline. */
const roughQuery = (title: string) =>
  title.split(/[:,–-]/)[0].split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w.toLowerCase())).slice(0, 4).join(" ");

const briefCache = new Map<string, { at: number; brief: NewsBrief }>();

/**
 * The news wall: the main story (or a topic the person tapped), every article on it this
 * week, coverage statistics counted from those articles, and ILMU's panels written only
 * from their headlines.
 */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const g = await guardedContext(params.get("memberId") ?? "");
  if ("error" in g) return NextResponse.json({ error: g.error, needPin: g.needPin }, { status: g.status });

  try {
    const asked = (params.get("topic") ?? "").trim().slice(0, 80);
    const top = asked ? null : (await headlines())[0];
    if (!asked && !top) return NextResponse.json({ error: "Tiada berita sekarang." }, { status: 502 });
    const title = asked || top!.title;
    const ilmu = brainMode() === "ilmu";

    let query = asked;
    if (!query) query = (ilmu ? await ilmuNewsQuery(title).catch(() => "") : "") || roughQuery(title);
    query = query.split(/\s+/).slice(0, 3).join(" ");
    let articles: Headline[] = await searchNews(query).catch(() => []);
    // Too narrow: try the shorter word pairs and keep the widest coverage.
    const words = query.split(" ");
    for (let i = 0; articles.length < 10 && i + 2 <= words.length && words.length > 2; i++) {
      const pair = words.slice(i, i + 2).join(" ");
      const more = await searchNews(pair).catch(() => []);
      if (more.length > articles.length) { articles = more; query = pair; }
    }
    if (top && !articles.some((a) => a.title === top.title)) articles.unshift(top);

    // Statistics, counted from the articles themselves.
    const bySource = new Map<string, number>();
    for (const a of articles) if (a.source) bySource.set(a.source, (bySource.get(a.source) ?? 0) + 1);
    const now = Date.now();
    const days = Array.from({ length: 7 }, (_, i) => ({ daysAgo: 6 - i, count: 0 }));
    for (const a of articles) {
      const t = Date.parse(a.at);
      if (Number.isNaN(t)) continue;
      const ago = Math.floor((now - t) / 86_400_000);
      if (ago >= 0 && ago < 7) days[6 - ago].count++;
    }
    const latest = articles.map((a) => Date.parse(a.at)).filter((t) => !Number.isNaN(t)).sort((a, b) => b - a)[0];

    // ILMU's panels, cached with the articles.
    let brief: NewsBrief | null = null;
    const key = query.toLowerCase();
    const hit = briefCache.get(key);
    if (hit && now - hit.at < 30 * 60_000) brief = hit.brief;
    else if (ilmu && articles.length) {
      brief = await ilmuNewsBrief(title, articles.map((a) => ({ tajuk: a.title, sumber: a.source }))).catch((e) => {
        console.error("[news brief]", e);
        return null;
      });
      if (brief) {
        // Keep only numbers that really appear in a headline.
        const text = articles.map((a) => a.title).join(" ");
        brief.angka = brief.angka.filter((a) => (a.nilai.match(/\d[\d.,]*/g) ?? []).every((n) => text.includes(n)));
        if (articles.length >= 5) briefCache.set(key, { at: now, brief });
      }
    }

    return NextResponse.json({
      title, query,
      articles: articles.slice(0, 12).map((a) => ({ title: a.title, source: a.source, at: a.at, link: a.link })),
      stats: {
        total: articles.length,
        papers: bySource.size,
        bySource: [...bySource.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([name, count]) => ({ name, count })),
        days,
        latest: latest ? new Date(latest).toISOString() : null,
      },
      brief,
    });
  } catch (e) {
    console.error("[news wall]", e);
    return NextResponse.json({ error: "Tak dapat dapatkan berita sekarang. Cuba sebentar lagi." }, { status: 502 });
  }
}
