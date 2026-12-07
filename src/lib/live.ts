import "server-only";
import { myDate, TZ } from "./time";

/**
 * Live public data, no key needed:
 * - MET Malaysia forecasts and warnings via data.gov.my
 * - JAKIM e-Solat prayer times
 * Cached in memory so a busy family does not hammer the APIs.
 */

const cache = new Map<string, { at: number; value: unknown }>();

async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as T;
  const value = await load();
  cache.set(key, { at: Date.now(), value });
  return value;
}

async function getJson(url: string) {
  const res = await fetch(url, { signal: AbortSignal.timeout(12_000), headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`${new URL(url).host} ${res.status}`);
  return res.json();
}

// ---------- Weather ----------
export type DayForecast = {
  date: string; morning: string; afternoon: string; night: string;
  summary: string; when: string; min: number; max: number;
};
export type WeatherWarning = { title: string; from: string; to: string; text: string };

type RawForecast = {
  location: { location_id: string; location_name: string };
  date: string; morning_forecast: string; afternoon_forecast: string; night_forecast: string;
  summary_forecast: string; summary_when: string; min_temp: number; max_temp: number;
};

export function forecast(district: string): Promise<DayForecast[]> {
  return cached(`fc:${district}`, 30 * 60_000, async () => {
    const url = `https://api.data.gov.my/weather/forecast?contains=${encodeURIComponent(district)}@location__location_name&sort=date&limit=60`;
    const all = (await getJson(url)) as RawForecast[];
    // "contains" also matches e.g. "Petaling Jaya": keep the exact place, else the first one found.
    const exact = all.find((r) => r.location.location_name.toLowerCase() === district.toLowerCase());
    const id = (exact ?? all[0])?.location.location_id;
    const today = myDate();
    const seen = new Set<string>();
    return all
      .filter((r) => r.location.location_id === id && r.date >= today && !seen.has(r.date) && seen.add(r.date))
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 7)
      .map((r) => ({
        date: r.date, morning: r.morning_forecast, afternoon: r.afternoon_forecast, night: r.night_forecast,
        summary: r.summary_forecast, when: r.summary_when, min: r.min_temp, max: r.max_temp,
      }));
  });
}

type RawWarning = {
  warning_issue: { title_bm: string; title_en: string };
  valid_from: string; valid_to: string; text_bm?: string; text_en?: string;
};

/**
 * Current MET warnings that name the family's state. Times from the API are Malaysia time
 * without an offset.
 */
export async function warnings(state: string): Promise<WeatherWarning[]> {
  const all = await allWarnings();
  const st = state.toLowerCase();
  return all.filter((w) => !w.text || w.text.toLowerCase().includes(st));
}

function allWarnings(): Promise<WeatherWarning[]> {
  return cached("warn", 15 * 60_000, async () => {
    const rows = (await getJson("https://api.data.gov.my/weather/warning?sort=-valid_from&limit=20")) as RawWarning[];
    const now = Date.now();
    const seen = new Set<string>();
    return rows
      .filter((w) => Date.parse(`${w.valid_to}+08:00`) >= now)
      // Sea-only warnings (strong winds and rough seas) do not matter to a household on land.
      .filter((w) => !/laut|seas/i.test(w.warning_issue.title_bm || w.warning_issue.title_en))
      .filter((w) => !seen.has(w.warning_issue.title_bm) && seen.add(w.warning_issue.title_bm))
      .map((w) => ({
        title: w.warning_issue.title_bm || w.warning_issue.title_en,
        from: w.valid_from, to: w.valid_to,
        text: w.text_bm || w.text_en || "",
      }));
  });
}

// ---------- Prayer times ----------
export type PrayerDay = {
  date: string; hijri: string;
  times: { key: string; name: string; time: string }[];
};

const PRAYERS: [string, string][] = [
  ["imsak", "Imsak"], ["fajr", "Subuh"], ["syuruk", "Syuruk"], ["dhuhr", "Zohor"],
  ["asr", "Asar"], ["maghrib", "Maghrib"], ["isha", "Isyak"],
];

type RawPrayer = Record<string, string>;

const MS_MONTHS = ["jan", "feb", "mac", "apr", "mei", "jun", "jul", "ogo", "sep", "okt", "nov", "dis"];

/** e-Solat dates look like "07-Dis-2026" (Malay month). Returns "2026-12-07". */
function isoFromSolat(d: string) {
  const [day, mon, year] = String(d).split("-");
  const m = MS_MONTHS.indexOf(String(mon).slice(0, 3).toLowerCase()) + 1;
  return m ? `${year}-${String(m).padStart(2, "0")}-${day.padStart(2, "0")}` : "";
}

/** e-Solat rows for a period ("week" = today + 6 days, "month" = this month), keyed by date. */
function solatRows(zone: string, period: "week" | "month"): Promise<Record<string, RawPrayer>> {
  return cached(`solat:${zone}:${period}:${myDate()}`, 6 * 60 * 60_000, async () => {
    const url = `https://www.e-solat.gov.my/index.php?r=esolatApi/takwimsolat&period=${period}&zone=${encodeURIComponent(zone)}`;
    const data = (await getJson(url)) as { status: string; prayerTime?: RawPrayer[] };
    if (!data.prayerTime?.length) throw new Error(`e-Solat: ${data.status}`);
    return Object.fromEntries(data.prayerTime.map((r) => [isoFromSolat(r.date), r]));
  });
}

/** Prayer times for today, or a day ahead (1 = esok, 2 = lusa, up to 6). */
export async function prayerTimes(zone: string, daysAhead = 0): Promise<PrayerDay> {
  const date = myDate(Math.max(0, Math.min(6, Math.round(daysAhead))));
  const row = (await solatRows(zone, "week"))[date] ?? (await solatRows(zone, "month"))[date];
  if (!row) throw new Error(`e-Solat: no times for ${date}`);
  return {
    date,
    hijri: row.hijri,
    times: PRAYERS.map(([key, name]) => ({ key, name, time: String(row[key] ?? "").slice(0, 5) })),
  };
}

/** Next prayer from now (Malaysia time), skipping Imsak and Syuruk. */
export function nextPrayer(day: PrayerDay, now = new Date()) {
  const hhmm = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
  const real = day.times.filter((p) => !["imsak", "syuruk"].includes(p.key));
  return real.find((p) => p.time > hhmm) ?? null;
}

// ---------- News ----------
export type Headline = { title: string; source: string; at: string; link: string };

const NEWS_FEEDS = [
  // Google News Malaysia in Malay: the top stories, ranked, from many papers.
  { url: "https://news.google.com/rss?hl=ms&gl=MY&ceid=MY:ms", source: "" },
  // Fallback: Berita Harian, latest first.
  { url: "https://www.bharian.com.my/feed", source: "Berita Harian" },
];

const decode = (s: string) =>
  s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

function parseFeed(xml: string, fallbackSource: string): Headline[] {
  const items = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
  return items.map((it) => {
    const tag = (name: string) => decode(it.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`))?.[1] ?? "");
    let title = tag("title");
    let source = tag("source") || fallbackSource;
    // Google News titles end in " - Paper name".
    const dash = title.lastIndexOf(" - ");
    if (!fallbackSource && dash > 0) { source ||= title.slice(dash + 3); title = title.slice(0, dash); }
    const link = tag("link");
    return { title, source, at: tag("pubDate"), link: /^https?:\/\//.test(link) ? link : "" };
  }).filter((h) => h.title);
}

/** Today's top Malaysian headlines in Malay, cached 30 minutes. */
export function headlines(): Promise<Headline[]> {
  return cached("news", 30 * 60_000, async () => {
    for (const feed of NEWS_FEEDS) {
      try {
        const res = await fetch(feed.url, {
          signal: AbortSignal.timeout(10_000),
          headers: { Accept: "application/rss+xml, application/xml", "User-Agent": "Mozilla/5.0 (TUAH family assistant)" },
        });
        if (!res.ok) throw new Error(`${new URL(feed.url).host} ${res.status}`);
        const list = parseFeed(await res.text(), feed.source);
        if (list.length) return list.slice(0, 10);
      } catch (e) {
        console.error("[news]", e);
      }
    }
    throw new Error("no news feed reachable");
  });
}

/** Every recent article on one topic (Google News Malaysia search), cached 30 minutes. */
export function searchNews(query: string): Promise<Headline[]> {
  const q = query.trim().slice(0, 80);
  return cached(`news:${q.toLowerCase()}`, 30 * 60_000, async () => {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(`${q} when:7d`)}&hl=ms&gl=MY&ceid=MY:ms`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(10_000),
      headers: { Accept: "application/rss+xml, application/xml", "User-Agent": "Mozilla/5.0 (TUAH family assistant)" },
    });
    if (!res.ok) throw new Error(`news search ${res.status}`);
    return parseFeed(await res.text(), "").slice(0, 60);
  });
}

// ---------- Wikipedia (general knowledge) ----------
export type WikiPage = { title: string; extract: string; image: string | null; url: string; lang: "ms" | "en" };
const WIKI_HEADERS = { "User-Agent": "TUAH-family-assistant/1.0", Accept: "application/json" };

async function wikiSummary(lang: "ms" | "en", title: string): Promise<WikiPage | null> {
  if (!title) return null;
  const res = await fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}`, {
    signal: AbortSignal.timeout(8_000), headers: WIKI_HEADERS,
  });
  if (!res.ok) return null;
  const j = await res.json();
  if (j.type === "disambiguation" || !j.extract) return null;
  return {
    title: j.title, extract: String(j.extract).slice(0, 1500), image: j.thumbnail?.source ?? null,
    url: j.content_urls?.desktop?.page ?? `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title)}`, lang,
  };
}

async function wikiSearch(lang: "ms" | "en", q: string): Promise<string> {
  const res = await fetch(`https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=1&format=json`, {
    signal: AbortSignal.timeout(8_000), headers: WIKI_HEADERS,
  });
  if (!res.ok) return "";
  return (await res.json()).query?.search?.[0]?.title ?? "";
}

/** The best Wikipedia page: the exact Malay title, then the exact English one, then a search. Cached a day. */
export function wikiFind(msTitle: string, enTitle: string, query: string): Promise<WikiPage | null> {
  return cached(`wiki:${msTitle}|${enTitle}|${query}`.toLowerCase(), 24 * 3600_000, async () => {
    const tries: (() => Promise<WikiPage | null>)[] = [
      () => wikiSummary("ms", msTitle),
      () => wikiSummary("en", enTitle),
      async () => wikiSummary("en", await wikiSearch("en", enTitle || query)),
      async () => wikiSummary("ms", await wikiSearch("ms", msTitle || query)),
    ];
    for (const t of tries) {
      const page = await t().catch(() => null);
      if (page) return page;
    }
    return null;
  });
}
