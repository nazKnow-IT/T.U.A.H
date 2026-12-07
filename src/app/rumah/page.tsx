"use client";

import Link from "next/link";
import { useState } from "react";
import { useFamily } from "@/components/FamilyProvider";
import { UsageProof } from "@/components/UsageProof";
import { Card, Empty, Pill, Screen, Toast, fmtDate, inDays, nameOf, useBoard, useLive } from "@/components/ui";

export default function RumahPage() {
  const { speaker } = useFamily();
  const { board, error, flash, run } = useBoard();
  const { live } = useLive();
  const [reminder, setReminder] = useState("");

  const today = new Intl.DateTimeFormat("ms-MY", { timeZone: "Asia/Kuala_Lumpur", weekday: "long", day: "numeric", month: "long" }).format(new Date());
  const todo = board?.chores.filter((c) => c.status === "todo") ?? [];
  const mine = todo.filter((c) => c.assignee_id === speaker?.id);
  const low = board?.pantry.filter((p) => p.qty <= p.low_at || (p.expires_in !== null && p.expires_in <= 2)) ?? [];
  const due = board?.appliances.filter((a) =>
    (a.service_in !== null && a.service_in <= 14) || (a.warranty_in !== null && a.warranty_in >= 0 && a.warranty_in <= 30)) ?? [];
  const wx = live?.forecast?.[0];
  const next = live?.prayer?.next;

  return (
    <Screen title="Rumah" sub={today}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Card title="Waktu solat" action={<Link href="/cuaca" className="text-xs font-semibold text-holo">Semua</Link>}>
          {live?.prayer ? (
            <p className="text-lg font-bold">
              {next ? <>{next.name} <span className="font-mono text-gold">{next.time}</span></> : "Isyak sudah masuk"}
              <span className="block text-xs font-normal text-tx3">Zon {live.zone} · JAKIM e-Solat</span>
            </p>
          ) : <Empty>{live ? "Waktu solat tidak dapat dimuat." : "Memuat..."}</Empty>}
        </Card>
        <Card title="Cuaca hari ini" action={<Link href="/cuaca" className="text-xs font-semibold text-holo">7 hari</Link>}>
          {wx ? (
            <p className="text-lg font-bold">
              {wx.summary}
              <span className="block text-xs font-normal text-tx3">{live?.district} · {wx.min}–{wx.max}°C · MET Malaysia</span>
            </p>
          ) : <Empty>{live ? "Ramalan tidak dapat dimuat." : "Memuat..."}</Empty>}
          {!!live?.warnings?.length && <p className="mt-2 text-xs font-semibold text-warn">Amaran: {live.warnings[0].title}</p>}
        </Card>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-3">
        <Stat href="/tugasan" n={mine.length} label={`tugasan ${speaker?.name ?? ""}`} />
        <Stat href="/dapur" n={low.length} label="barang dapur" tone={low.length ? "warn" : undefined} />
        <Stat href="/alat" n={due.length} label="alat perlu perhatian" tone={due.length ? "warn" : undefined} />
      </div>

      <UsageProof />

      <Card title="Acara akan datang" className="mt-3">
        {!board ? <Empty>Memuat...</Empty> : board.events.length === 0 ? <Empty>Tiada acara.</Empty> : (
          <ul className="divide-y divide-edge">
            {board.events.slice(0, 6).map((e) => (
              <li key={e.id} className="flex items-baseline justify-between gap-3 py-2">
                <span>
                  <span className="font-semibold">{e.title}</span>
                  <span className="block text-xs text-tx3">{nameOf(board, e.member_id)}{e.location ? ` · ${e.location}` : ""}</span>
                </span>
                <span className="shrink-0 text-right font-mono text-xs text-tx2">
                  {fmtDate(e.starts_at)}<br />{fmtDate(e.starts_at, { hour: "numeric", minute: "2-digit" })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Peringatan" className="mt-3">
        {board && board.reminders.length === 0 && <Empty>Tiada peringatan.</Empty>}
        <ul className="divide-y divide-edge">
          {board?.reminders.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 py-2">
              <span>
                {r.title}
                <span className="block text-xs text-tx3">
                  {nameOf(board, r.member_id)}{r.due_at ? ` · ${fmtDate(r.due_at)}` : ""}
                </span>
              </span>
              <button
                onClick={() => run("complete_reminder", { title: r.title }, () => "Peringatan selesai.")}
                className="min-h-11 shrink-0 rounded-full border border-edge px-4 text-xs font-semibold text-tx2 hover:text-ok"
              >
                Selesai
              </button>
            </li>
          ))}
        </ul>
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!reminder.trim()) return;
            run("set_reminder", { title: reminder.trim() }, () => "Peringatan disimpan.");
            setReminder("");
          }}
        >
          <label htmlFor="rem" className="sr-only">Peringatan baru</label>
          <input id="rem" value={reminder} onChange={(e) => setReminder(e.target.value)} placeholder="Ingatkan saya..." maxLength={120}
            className="min-w-0 flex-1 rounded-full border border-edge bg-white/5 px-4 py-2 outline-none focus:border-gold" />
          <button className="min-h-11 rounded-full bg-gold px-4 text-sm font-bold text-[#1a0a12]">Tambah</button>
        </form>
      </Card>

      {due.length > 0 && (
        <Card title="Alat" className="mt-3">
          <ul className="flex flex-col gap-1 text-sm">
            {due.map((a) => (
              <li key={a.id} className="flex justify-between gap-2">
                <span>{a.name}</span>
                {a.service_in !== null && a.service_in <= 14
                  ? <Pill tone={a.service_in < 0 ? "bad" : "warn"}>servis {inDays(a.service_in)}</Pill>
                  : <Pill tone="warn">waranti tamat {inDays(a.warranty_in ?? 0)}</Pill>}
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Toast flash={flash} error={error} />
    </Screen>
  );
}

function Stat({ href, n, label, tone }: { href: string; n: number; label: string; tone?: "warn" }) {
  return (
    <Link href={href} className="glass flex flex-col rounded-2xl p-3 hover:border-gold/40">
      <span className={`font-mono text-2xl font-bold ${tone === "warn" ? "text-warn" : "text-tx"}`}>{n}</span>
      <span className="text-xs text-tx3">{label}</span>
    </Link>
  );
}
