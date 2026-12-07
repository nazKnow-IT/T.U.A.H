"use client";

import { useEffect, useState } from "react";
import { useFamily } from "./FamilyProvider";

type Proof = {
  days: number; commands: number; activeMembers: number; totalMembers: number;
  choresDone: number; points: number; notices: number; noticeReads: number; receipts: number; spent: number;
  perDay: { day: string; count: number }[];
  people: { name: string; color: string; count: number }[];
  ilmu: { kind: string; count: number }[];
};

const KIND: Record<string, string> = { chat: "Otak (chat)", asr: "Pendengaran", tts: "Suara", vision: "Penglihatan" };
const dayLabel = (d: string) =>
  new Intl.DateTimeFormat("ms-MY", { weekday: "short", day: "numeric", timeZone: "Asia/Kuala_Lumpur" }).format(new Date(`${d}T12:00:00+08:00`));

/** "Bukti guna": how the family used Tuah this week, counted from the saved records. */
export function UsageProof() {
  const { speaker, api } = useFamily();
  const speakerId = speaker?.id;
  const [p, setP] = useState<Proof | null>(null);

  useEffect(() => {
    if (!speakerId) return;
    let cancelled = false;
    api<Proof>(`/api/usage?memberId=${encodeURIComponent(speakerId)}`, { cache: "no-store" })
      .then(({ ok, data }) => { if (ok && !cancelled) setP(data); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [api, speakerId]);

  if (!p) return null;
  const maxDay = Math.max(1, ...p.perDay.map((d) => d.count));
  const maxPerson = Math.max(1, ...p.people.map((x) => x.count));
  const ilmuTotal = p.ilmu.reduce((n, k) => n + k.count, 0);

  return (
    <section className="glass mt-3 rounded-2xl p-4" aria-label="Penggunaan keluarga">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="text-base font-bold">Penggunaan keluarga</h2>
        <span className="font-mono text-[10px] uppercase tracking-widest text-tx3">{p.days} hari lepas</span>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Num n={p.commands} label="arahan kepada Tuah" />
        <Num n={p.choresDone} label={`tugasan siap · ${p.points} mata`} />
        <Num n={p.notices} label={`pengumuman · ${p.noticeReads} kali dibaca`} />
        <Num n={p.receipts} label={`resit diimbas${p.spent ? ` · RM${p.spent.toFixed(2)}` : ""}`} />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-widest text-tx3">Ikut ahli · {p.activeMembers}/{p.totalMembers} aktif</p>
          <ul className="mt-1.5 flex flex-col gap-1">
            {p.people.map((x) => (
              <li key={x.name} className="grid grid-cols-[4rem_1fr_1.5rem] items-center gap-2 text-xs">
                <span className="truncate text-tx2">{x.name}</span>
                <span className="h-2 overflow-hidden rounded-full bg-white/5">
                  <span className="bar block h-full rounded-full" style={{ width: `${(x.count / maxPerson) * 100}%`, background: x.color }} />
                </span>
                <span className="text-right font-mono tabular-nums text-tx3">{x.count}</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="font-mono text-[10px] uppercase tracking-widest text-tx3">Arahan setiap hari</p>
          <div className="mt-1.5 flex h-16 items-end gap-1.5" aria-label="Arahan setiap hari">
            {p.perDay.map((d) => (
              <div key={d.day} className="flex flex-1 flex-col items-center gap-1">
                <span className="grow-y w-full rounded-t bg-gold/70" style={{ height: `${Math.max(3, (d.count / maxDay) * 48)}px` }} title={`${d.count} arahan`} />
                <span className="font-mono text-[9px] text-tx3">{dayLabel(d.day)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <p className="mt-4 font-mono text-[10px] uppercase tracking-widest text-tx3">Model ILMU digunakan · {ilmuTotal} panggilan</p>
      <div className="mt-1.5 flex flex-wrap gap-2">
        {p.ilmu.map((k) => (
          <span key={k.kind} className="rounded-full border border-holo/30 px-3 py-1 text-xs text-tx2">
            {KIND[k.kind] ?? k.kind} <span className="font-mono text-holo">{k.count}</span>
          </span>
        ))}
      </div>
    </section>
  );
}

const Num = ({ n, label }: { n: number; label: string }) => (
  <div>
    <p className="font-mono text-2xl font-bold tabular-nums text-tx">{n}</p>
    <p className="text-xs leading-snug text-tx3">{label}</p>
  </div>
);
