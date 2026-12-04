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

export function prayerTimes(zone: string): Promise<PrayerDay> {
  const today = myDate();
  return cached(`solat:${zone}:${today}`, 6 * 60 * 60_000, async () => {
    const url = `https://www.e-solat.gov.my/index.php?r=esolatApi/takwimsolat&period=today&zone=${encodeURIComponent(zone)}`;
    const data = (await getJson(url)) as { status: string; prayerTime?: RawPrayer[] };
    const row = data.prayerTime?.[0];
    if (!row) throw new Error(`e-Solat: ${data.status}`);
    return {
      date: today,
      hijri: row.hijri,
      times: PRAYERS.map(([key, name]) => ({ key, name, time: String(row[key] ?? "").slice(0, 5) })),
    };
  });
}

/** Next prayer from now (Malaysia time), skipping Imsak and Syuruk. */
export function nextPrayer(day: PrayerDay, now = new Date()) {
  const hhmm = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
  const real = day.times.filter((p) => !["imsak", "syuruk"].includes(p.key));
  return real.find((p) => p.time > hhmm) ?? null;
}
