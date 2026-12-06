"use client";

import { useState } from "react";
import { Card, Empty, Screen, Toast, fmtDate, useBoard, useLive } from "@/components/ui";
import { PLACES, PLACE_STATES } from "@/lib/places";

export default function CuacaPage() {
  const { live, failed, reload } = useLive();
  const { run, flash, error } = useBoard();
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

      {live && (
        <LocationCard
          key={live.district}
          district={live.district}
          state={live.state}
          zone={live.zone}
          onSave={async (place) => {
            const r = await run("set_location", { place }, (o) => `Lokasi ditukar ke ${o.kawasan}, ${o.negeri}.`);
            if (r?.ok) reload();
          }}
        />
      )}
      <Toast flash={flash} error={error} />
    </Screen>
  );
}

/** Where the family lives. Anyone in the family can change it; weather and prayer times follow. */
function LocationCard({ district, state, zone, onSave }: {
  district: string; state: string; zone: string; onSave: (place: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [st, setSt] = useState(state);
  const [place, setPlace] = useState(district);
  const [saving, setSaving] = useState(false);
  const field = "w-full rounded-full border border-edge bg-white/5 px-4 py-2 outline-none focus:border-gold";
  const places = PLACES.filter((p) => p.state === st);

  return (
    <Card
      title="Lokasi keluarga"
      className="mt-3"
      action={!open && (
        <button onClick={() => setOpen(true)} className="glass min-h-11 rounded-full px-4 text-sm font-semibold text-tx2 hover:text-tx">
          Tukar
        </button>
      )}
    >
      <p className="text-sm text-tx2">{district}, {state} <span className="text-tx3">· zon solat {zone}</span></p>
      {open && (
        <form
          className="mt-3 flex flex-col gap-2 sm:flex-row"
          onSubmit={async (e) => {
            e.preventDefault();
            setSaving(true);
            await onSave(place);
            setSaving(false);
            setOpen(false);
          }}
        >
          <label htmlFor="loc-state" className="sr-only">Negeri</label>
          <select
            id="loc-state" value={st} className={field}
            onChange={(e) => { setSt(e.target.value); setPlace(PLACES.find((p) => p.state === e.target.value)?.name ?? ""); }}
          >
            {PLACE_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <label htmlFor="loc-place" className="sr-only">Daerah</label>
          <select id="loc-place" value={place} onChange={(e) => setPlace(e.target.value)} className={field}>
            {places.map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}
          </select>
          <div className="flex gap-2">
            <button type="button" onClick={() => setOpen(false)} className="glass min-h-11 flex-1 rounded-full px-4 text-sm font-semibold text-tx2">
              Batal
            </button>
            <button disabled={saving || !place} className="min-h-11 flex-1 rounded-full bg-gold px-5 text-sm font-bold text-[#1a0a12] disabled:opacity-50">
              {saving ? "Menyimpan..." : "Simpan"}
            </button>
          </div>
        </form>
      )}
      <p className="mt-2 text-xs text-tx3">Sesiapa dalam keluarga boleh tukar. Boleh juga sebut: &quot;Tuah, kami tinggal di Ipoh.&quot;</p>
    </Card>
  );
}
