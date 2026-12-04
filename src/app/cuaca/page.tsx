"use client";

import { Card, Empty, Screen, fmtDate, useLive } from "@/components/ui";

export default function CuacaPage() {
  const { live, failed } = useLive();
  const nextKey = live?.prayer?.next?.name;

  return (
    <Screen title="Cuaca & Solat" sub={live ? `${live.district} · zon ${live.zone}` : undefined}>
      {!!live?.warnings?.length && (
        <section className="mb-3 rounded-2xl border border-warn/40 bg-warn/10 p-4" role="alert">
          <h2 className="font-bold text-warn">Amaran MET Malaysia</h2>
          <ul className="mt-1 flex flex-col gap-1 text-sm">
            {live.warnings.slice(0, 4).map((w) => (
              <li key={w.title + w.from}>
                {w.title}
                <span className="block text-xs text-tx3">
                  Sah hingga {fmtDate(`${w.to}+08:00`, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Card title="Waktu solat hari ini">
        {live?.prayer ? (
          <>
            <ul className="grid grid-cols-4 gap-2 sm:grid-cols-7">
              {live.prayer.times.map((p) => {
                const next = p.name === nextKey;
                return (
                  <li key={p.key} className={`rounded-xl border p-2 text-center ${next ? "border-gold bg-gold/10" : "border-edge"}`}>
                    <span className={`block text-xs ${next ? "font-bold text-gold" : "text-tx3"}`}>{p.name}</span>
                    <span className="font-mono text-sm">{p.time}</span>
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-xs text-tx3">Hijrah {live.prayer.hijri} · Sumber: JAKIM e-Solat</p>
          </>
        ) : <Empty>{live || failed ? "Waktu solat tidak dapat dimuat sekarang." : "Memuat..."}</Empty>}
      </Card>

      <Card title="Ramalan 7 hari" className="mt-3">
        {live?.forecast?.length ? (
          <ul className="divide-y divide-edge">
            {live.forecast.map((d, i) => (
              <li key={d.date} className="flex items-center justify-between gap-3 py-2.5">
                <span className="min-w-0">
                  <span className="font-semibold">{i === 0 ? "Hari ini" : i === 1 ? "Esok" : fmtDate(`${d.date}T12:00:00+08:00`)}</span>
                  <span className="block text-sm text-tx2">{d.summary}{d.when && d.when !== "Tiada" ? ` (${d.when.toLowerCase()})` : ""}</span>
                  <span className="block text-xs text-tx3">Pagi: {d.morning} · Petang: {d.afternoon} · Malam: {d.night}</span>
                </span>
                <span className="shrink-0 font-mono text-sm"><span className="text-tx3">{d.min}°</span> / {d.max}°</span>
              </li>
            ))}
          </ul>
        ) : <Empty>{live || failed ? "Ramalan tidak dapat dimuat sekarang." : "Memuat..."}</Empty>}
        <p className="mt-2 text-xs text-tx3">Sumber: MET Malaysia melalui data.gov.my</p>
      </Card>
    </Screen>
  );
}
