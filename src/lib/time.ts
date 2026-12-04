/** Malaysia time helpers. Everything Tuah says about "today" uses Asia/Kuala_Lumpur. */
export const TZ = "Asia/Kuala_Lumpur";

/** YYYY-MM-DD in Malaysia, offset by whole days. */
export function myDate(offsetDays = 0, from = new Date()): string {
  const d = new Date(from.getTime() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
}

export function myTime(d = new Date()): string {
  return new Intl.DateTimeFormat("ms-MY", { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(d);
}

export function myLongDate(d = new Date()): string {
  return new Intl.DateTimeFormat("ms-MY", {
    timeZone: TZ, weekday: "long", day: "numeric", month: "long", year: "numeric",
  }).format(d);
}

/** Whole days from today (Malaysia) to a YYYY-MM-DD date. Negative = past. */
export function daysUntil(ymd: string): number {
  const a = Date.parse(`${myDate()}T00:00:00Z`);
  const b = Date.parse(`${ymd.slice(0, 10)}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

/** ISO timestamp for a Malaysia wall-clock time (UTC+8, no DST). */
export function myIso(ymd: string, hhmm = "09:00"): string {
  return new Date(`${ymd}T${hhmm}:00+08:00`).toISOString();
}

export function addMonths(ymd: string, months: number): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}
