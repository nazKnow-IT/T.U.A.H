"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { speak } from "@/lib/client/speech";
import { useFamily } from "./FamilyProvider";

type Item = { id: string; text: string; from: string; at: string; mine: boolean; unread: boolean; readBy: string[]; waiting: string[] };
type Data = { canSend: boolean; items: Item[] };

const ago = (iso: string) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (m < 1) return "baru tadi";
  if (m < 60) return `${m} min lalu`;
  if (m < 1440) return `${Math.round(m / 60)} jam lalu`;
  return `${Math.round(m / 1440)} hari lalu`;
};

/**
 * Announcements from Mak or Ayah. Everyone else sees unread ones at the top of the Tuah screen,
 * hears Tuah read them once, and taps "Baik, faham". Parents can send one to everyone and see
 * who has read it. `refresh` changes after Tuah runs a tool, so a spoken announcement shows here.
 */
export function Announcements({ ilmu, voiceOn, refresh }: { ilmu: boolean; voiceOn: boolean; refresh: number }) {
  const { speaker, locked, api } = useFamily();
  const speakerId = speaker?.id;
  const [data, setData] = useState<Data | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const spoken = useRef(new Set<string>());

  const load = useCallback(async () => {
    if (!speakerId || locked) return;
    const { ok, data } = await api<Data>(`/api/announcements?memberId=${encodeURIComponent(speakerId)}`, { cache: "no-store" });
    if (ok) setData(data);
  }, [api, speakerId, locked]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const timer = setInterval(load, 30_000);
    return () => { clearTimeout(first); clearInterval(timer); };
  }, [load, refresh]);

  const unread = useMemo(() => data?.items.filter((a) => a.unread && !a.mine) ?? [], [data]);
  const sent = data?.canSend ? data.items.filter((a) => a.mine).slice(0, 2) : [];

  // Tuah reads each new announcement aloud once.
  useEffect(() => {
    if (!voiceOn || !speakerId) return;
    const fresh = unread.filter((a) => !spoken.current.has(a.id));
    if (!fresh.length) return;
    fresh.forEach((a) => spoken.current.add(a.id));
    speak(fresh.map((a) => `Pengumuman dari ${a.from}: ${a.text}`).join(". "), ilmu, speakerId).catch(() => {});
  }, [unread, voiceOn, ilmu, speakerId]);

  async function ack(id: string) {
    if (!speakerId) return;
    setData((d) => d && { ...d, items: d.items.map((a) => (a.id === id ? { ...a, unread: false } : a)) });
    await api(`/api/announcements`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ memberId: speakerId, id }) });
  }

  async function send() {
    if (!speakerId || !text.trim()) return;
    setBusy(true);
    setError("");
    const { ok, data: out } = await api<{ error?: string }>(`/api/announcements`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ memberId: speakerId, text }),
    });
    setBusy(false);
    if (!ok) { setError(out.error || "Tak dapat hantar."); return; }
    setText("");
    setOpen(false);
    load();
  }

  if (!data || (!unread.length && !data.canSend)) return null;

  return (
    <section className="mt-3 flex flex-col gap-2" aria-label="Pengumuman keluarga">
      {unread.map((a) => (
        <article key={a.id} className="panel-in rounded-2xl border border-gold/50 bg-gold/10 p-4" role="status">
          <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.25em] text-gold2">
            <span className="size-1.5 animate-pulse rounded-full bg-gold" /> Pengumuman dari {a.from} · {ago(a.at)}
          </p>
          <p className="mt-1.5 text-lg font-semibold leading-snug text-tx">{a.text}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={() => ack(a.id)} className="rounded-full bg-gold px-4 py-1.5 text-sm font-semibold text-g0 hover:bg-gold2">
              Baik, faham
            </button>
            <button onClick={() => speak(`Pengumuman dari ${a.from}: ${a.text}`, ilmu, speakerId)} className="rounded-full border border-gold/40 px-3 py-1.5 text-sm text-tx2 hover:text-tx">
              ▶ Dengar
            </button>
          </div>
        </article>
      ))}

      {sent.map((a) => (
        <article key={a.id} className="rounded-2xl border border-holo/25 bg-holo/[0.04] p-3 text-sm">
          <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-holo">Pengumuman anda · {ago(a.at)}</p>
          <p className="mt-1 text-tx">{a.text}</p>
          <p className="mt-1.5 text-xs text-tx2">
            {a.readBy.length ? <>✓ Faham: {a.readBy.join(", ")}</> : "Belum ada yang baca"}
            {a.waiting.length ? <span className="text-tx3"> · Menunggu: {a.waiting.join(", ")}</span> : <span className="text-holo"> · Semua sudah faham</span>}
          </p>
        </article>
      ))}

      {data.canSend && (open ? (
        <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex flex-col gap-2 rounded-2xl border border-edge p-3">
          <label htmlFor="announce" className="text-xs text-tx2">Pengumuman kepada semua ahli keluarga</label>
          <input
            id="announce" value={text} onChange={(e) => setText(e.target.value)} maxLength={280} autoFocus
            placeholder="Contoh: Kemas bilik sebelum maghrib"
            className="rounded-xl border border-edge bg-white/5 px-3 py-2 text-sm text-tx outline-none focus:border-holo"
          />
          {error && <p className="text-xs text-bad">{error}</p>}
          <div className="flex gap-2">
            <button disabled={busy || !text.trim()} className="rounded-full bg-holo px-4 py-1.5 text-sm font-semibold text-g0 disabled:opacity-50">
              {busy ? "Menghantar…" : "Hantar kepada semua"}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="rounded-full border border-edge px-3 py-1.5 text-sm text-tx2">Batal</button>
          </div>
        </form>
      ) : (
        <button onClick={() => setOpen(true)} className="self-start rounded-full border border-holo/40 px-3 py-1.5 text-sm text-tx2 hover:text-tx">
          📣 Buat pengumuman
        </button>
      ))}
    </section>
  );
}
