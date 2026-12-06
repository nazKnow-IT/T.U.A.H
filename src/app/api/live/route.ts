import { NextResponse } from "next/server";
import { getFamily } from "@/lib/family";
import { forecast, nextPrayer, prayerTimes, warnings } from "@/lib/live";

export const dynamic = "force-dynamic";

/** Weather (MET via data.gov.my) and prayer times (JAKIM e-Solat) for the family's area. */
export async function GET() {
  const family = await getFamily();
  const [fc, warn, solat] = await Promise.allSettled([
    forecast(family.district), warnings(family.state), prayerTimes(family.prayer_zone),
  ]);
  return NextResponse.json({
    district: family.district,
    state: family.state,
    zone: family.prayer_zone,
    forecast: fc.status === "fulfilled" ? fc.value : null,
    warnings: warn.status === "fulfilled" ? warn.value : null,
    prayer: solat.status === "fulfilled" ? { ...solat.value, next: nextPrayer(solat.value) } : null,
  });
}
