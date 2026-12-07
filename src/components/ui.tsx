"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useFamily } from "./FamilyProvider";

const TABS = [
  { href: "/", label: "Tuah", icon: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 5a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z" },
  { href: "/rumah", label: "Rumah", icon: "M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" },
  { href: "/tugasan", label: "Tugasan", icon: "M9 11l2 2 4-4M5 4h14v16H5z" },
  { href: "/dapur", label: "Dapur", icon: "M4 10h16M6 10v9h12v-9M8 6c0-1 1-2 2-2M14 6c0-1 1-2 2-2" },
  { href: "/cuaca", label: "Cuaca", icon: "M7 17a4 4 0 1 1 1-7.9A5 5 0 0 1 18 10a3.5 3.5 0 0 1 0 7z" },
  { href: "/alat", label: "Alat", icon: "M14 6l4 4M4 20l7-7M13 4a5 5 0 0 0 7 7l-9 9-7-7z" },
];

export function AppNav() {
  const path = usePathname();
  return (
    <nav aria-label="Skrin" className="fixed inset-x-0 bottom-0 z-30 border-t border-edge bg-g0/90 backdrop-blur-xl pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto grid max-w-3xl grid-cols-6">
        {TABS.map((t) => {
          const active = t.href === "/" ? path === "/" : path.startsWith(t.href);
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${active ? "text-gold" : "text-tx3 hover:text-tx2"}`}
              >
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d={t.icon} />
                </svg>
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Family chips: the signed-in person is highlighted; tapping someone else asks for their PIN. */
export function SpeakerPicker({ compact = false }: { compact?: boolean }) {
  const { members, speaker, pick, lock } = useFamily();
  const [admin, setAdmin] = useState(false);
  return (
    <section aria-label="Siapa guna Tuah" className={compact ? "" : "mt-4"}>
      {!compact && <p className="mb-2 text-sm text-tx3">Hai {speaker?.name}! Tukar orang dengan tekan nama.</p>}
      <div className="flex flex-wrap items-center gap-2">
        {members.map((m) => {
          const on = m.id === speaker?.id;
          return (
            <button
              key={m.id}
              onClick={() => pick(m.id)}
              aria-pressed={on}
              className={`flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors ${
                on ? "bg-white/10" : "border-edge bg-glass text-tx2 hover:text-tx"
              }`}
              style={on ? { borderColor: m.avatar_color, color: m.avatar_color } : undefined}
            >
              <span className="size-2.5 rounded-full" style={{ background: m.avatar_color }} />
              {m.name}
              <span className="font-mono text-xs opacity-70">{m.points}</span>
            </button>
          );
        })}
        <button onClick={lock} className="min-h-11 px-2 text-xs font-semibold text-tx3 underline-offset-4 hover:text-tx2 hover:underline">
          Log keluar
        </button>
        {speaker?.role === "admin" && (
          <button onClick={() => setAdmin(!admin)} aria-expanded={admin}
            className="min-h-11 px-2 text-xs font-semibold text-tx3 underline-offset-4 hover:text-tx2 hover:underline">
            PIN keluarga
          </button>
        )}
      </div>
      {admin && speaker?.role === "admin" && <PinAdmin />}
    </section>
  );
}

/** Parents: reset a family member's PIN (they choose a new one at their next sign-in). */
function PinAdmin() {
  const { members, resetPin } = useFamily();
  const [note, setNote] = useState("");
  async function reset(id: string, name: string) {
    if (!confirm(`Set semula PIN ${name}? ${name} akan cipta PIN baru semasa log masuk.`)) return;
    const r = await resetPin(id);
    setNote(r.ok ? `PIN ${name} telah dikosongkan.` : r.error || "Gagal.");
  }
  return (
    <div className="glass mt-3 rounded-2xl p-3 text-sm">
      <p className="mb-2 text-xs text-tx3">Terlupa PIN? Kosongkan, kemudian dia cipta PIN baru.</p>
      <ul className="flex flex-col gap-1">
        {members.map((m) => (
          <li key={m.id} className="flex min-h-11 items-center justify-between gap-2">
            <span>{m.name} <span className="text-xs text-tx3">{m.pin_set ? "ada PIN" : "belum ada PIN"}</span></span>
            {m.pin_set && (
              <button onClick={() => reset(m.id, m.name)} className="min-h-11 px-2 text-xs font-semibold text-gold">Set semula</button>
            )}
          </li>
        ))}
      </ul>
      {note && <p className="mt-1 text-xs text-ok" role="status">{note}</p>}
    </div>
  );
}

/** Page frame for the skill screens. */
export function Screen({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  const { locked, askPin } = useFamily();
  return (
    <main className="songket mx-auto min-h-screen max-w-3xl px-4 pb-28 pt-4 sm:px-6">
      <header className="mb-4">
        <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
        {sub && <p className="text-sm text-tx3">{sub}</p>}
      </header>
      <SpeakerPicker compact />
      <div className="mt-5">
        {locked ? (
          <div className="glass rounded-2xl p-6 text-center">
            <p className="font-semibold">Sila log masuk dengan PIN dahulu.</p>
            <button onClick={askPin} className="mt-3 min-h-11 rounded-full bg-gold px-5 text-sm font-bold text-[#1a0a12]">Masukkan PIN</button>
          </div>
        ) : children}
      </div>
    </main>
  );
}

export function Card({ title, action, children, className = "" }: {
  title?: string; action?: React.ReactNode; children: React.ReactNode; className?: string;
}) {
  return (
    <section className={`glass rounded-2xl p-4 ${className}`}>
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h2 className="text-base font-bold">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Pill({ tone = "muted", children }: { tone?: "ok" | "bad" | "warn" | "holo" | "muted"; children: React.ReactNode }) {
  const c = { ok: "text-ok border-ok/40", bad: "text-bad border-bad/40", warn: "text-warn border-warn/40", holo: "text-holo border-holo/40", muted: "text-tx3 border-edge" }[tone];
  return <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold ${c}`}>{children}</span>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-2 text-sm text-tx3">{children}</p>;
}

// ---------- Data ----------
export type Board = {
  family: { name: string; district: string; state: string; zone: string };
  speaker: { id: string; name: string; role: string };
  members: { id: string; name: string; role: string; avatar_color: string; points: number }[];
  chores: { id: string; title: string; points: number; repeat: string; assignee_id: string | null; status: "todo" | "done"; needs_photo: boolean; done_at: string | null; photo_note: string | null }[];
  pantry: { id: string; name: string; qty: number; unit: string; low_at: number; location: string; expires_in: number | null }[];
  shopping: { id: string; item: string; added_by: string | null }[];
  events: { id: string; title: string; starts_at: string; member_id: string | null; location: string | null }[];
  appliances: { id: string; name: string; brand: string | null; room: string | null; warranty_ends: string | null; warranty_in: number | null; service_due: string | null; service_in: number | null; last_service: string | null }[];
  reminders: { id: string; title: string; due_at: string | null; member_id: string | null }[];
};

export type Live = {
  district: string; state: string; zone: string;
  forecast: { date: string; morning: string; afternoon: string; night: string; summary: string; when: string; min: number; max: number }[] | null;
  warnings: { title: string; from: string; to: string; text: string }[] | null;
  prayer: { date: string; hijri: string; times: { key: string; name: string; time: string }[]; next: { name: string; time: string } | null } | null;
};

/** Board data for the current speaker, plus a tool runner that refreshes it. */
export function useBoard() {
  const { speaker, locked, api, reloadMembers } = useFamily();
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState("");
  const [flash, setFlash] = useState("");

  const fetchBoard = useCallback(async () => {
    if (!speaker || locked) return null;
    return api<Board & { error?: string }>(`/api/board?memberId=${encodeURIComponent(speaker.id)}`);
  }, [speaker, locked, api]);

  const apply = useCallback((r: Awaited<ReturnType<typeof fetchBoard>>) => {
    if (!r) return;
    if (r.ok) { setBoard(r.data); setError(""); } else setError(r.data.error || "Tak dapat muat data.");
  }, []);

  const load = useCallback(async () => apply(await fetchBoard()), [apply, fetchBoard]);

  useEffect(() => {
    let alive = true;
    fetchBoard().then((r) => alive && apply(r));
    return () => { alive = false; };
  }, [fetchBoard, apply]);

  const run = useCallback(async (tool: string, args: Record<string, unknown>, okText?: (o: Record<string, unknown>) => string) => {
    if (!speaker) return null;
    const r = await api<Record<string, unknown>>("/api/tool", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberId: speaker.id, tool, args }),
    });
    if (r.ok) {
      if (okText) setFlash(okText(r.data));
      setError("");
    } else if (r.status !== 401) {
      setError(String(r.data.error ?? r.data.mesej ?? "Tak berjaya."));
    }
    await Promise.all([load(), reloadMembers()]);
    return r;
  }, [speaker, api, load, reloadMembers]);

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(""), 3500);
    return () => clearTimeout(t);
  }, [flash]);

  return { board, error, flash, setFlash, setError, load, run };
}

export function useLive() {
  const [live, setLive] = useState<Live | null>(null);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let alive = true;
    fetch("/api/live", { cache: "no-store" }).then((r) => r.json())
      .then((d) => { if (alive) { setLive(d); setFailed(false); } })
      .catch(() => alive && setFailed(true));
    return () => { alive = false; };
  }, [version]);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { live, failed, reload };
}

export function Toast({ flash, error }: { flash: string; error: string }) {
  if (!flash && !error) return null;
  return (
    <div aria-live="polite" className="fixed inset-x-0 bottom-20 z-40 flex justify-center px-4">
      <p className={`rise rounded-full border px-4 py-2 text-sm font-semibold shadow-lg backdrop-blur-xl ${error ? "border-bad/40 bg-g1/90 text-bad" : "border-ok/40 bg-g1/90 text-ok"}`}>
        {error || flash}
      </p>
    </div>
  );
}

export const nameOf = (board: Board | null, id: string | null) =>
  board?.members.find((m) => m.id === id)?.name ?? "Semua";

export const inDays = (n: number) =>
  n === 0 ? "hari ini" : n === 1 ? "esok" : n === -1 ? "semalam" : n < 0 ? `${-n} hari lepas` : `dalam ${n} hari`;

export const fmtDate = (iso: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }) =>
  new Intl.DateTimeFormat("ms-MY", { timeZone: "Asia/Kuala_Lumpur", ...opts }).format(new Date(iso));
