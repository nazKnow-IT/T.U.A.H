"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { useFamily } from "./FamilyProvider";
import { Announcements } from "./Announcements";
import { InfoWall, type WallRequest } from "./InfoWall";
import { NewsWall } from "./NewsWall";
import { Orb, type OrbState } from "./Orb";
import { SpeakerPicker } from "./ui";
import { shrink } from "@/lib/client/image";
import { daysUntil, myDate } from "@/lib/time";
import {
  browserListen, canBrowserListen, canRecord, recordAudio, speak, stopSpeaking,
} from "@/lib/client/speech";

type Status = { brain: "ilmu" | "offline"; speech: "ilmu" | "browser"; store: string };
type Turn = {
  id: number; who: "user" | "tuah"; text: string; name: string; color: string; tools?: string[]; note?: string; detail?: boolean;
  image?: string;
  /** The JARVIS wall this answer opens (recipe or general question). */
  wall?: WallRequest;
  /** ISO time, used for the day headings in the saved conversation. */
  at?: string;
};
type SavedMessage = { id: string; role: "user" | "assistant"; text: string; tools: string[]; at: string };

/** Where a detailed answer's facts came from, shown under it like a HUD readout. */
const SOURCES: Record<string, string> = {
  get_weather: "MET Malaysia", get_prayer_times: "JAKIM e-Solat", get_today_summary: "Ringkasan keluarga",
  get_pantry: "Stok dapur", get_shopping_list: "Senarai beli-belah", suggest_recipes: "Resipi",
  list_chores: "Tugasan", get_leaderboard: "Mata keluarga", list_events: "Kalendar", get_low_stock: "Stok dapur",
  list_appliances: "Peralatan", get_due_items: "Peralatan", list_reminders: "Peringatan", get_location: "Lokasi keluarga",
  get_time: "Jam", see_image: "ILMU Vision", get_news: "Akhbar Malaysia (Google News)", get_spending: "Resit dapur",
};
const sourcesOf = (tools: string[] = []) =>
  tools.length ? [...new Set(tools.map((t) => SOURCES[t] ?? "Data keluarga"))] : ["Pengetahuan ILMU"];
const sentences = (text: string) => text.match(/[^.!?]+[.!?]*/g)?.map((s) => s.trim()).filter(Boolean) ?? [text];

const SUGGESTIONS = [
  "Apa cerita hari ini?",
  "Apa tugasan saya?",
  "Dah siap sapu lantai",
  "Apa yang hampir habis di dapur?",
  "Tambah gula dan tepung dalam senarai",
  "Cuaca esok macam mana?",
  "Bila waktu maghrib?",
  "Apa berita utama hari ini?",
  "Nak masak apa malam ni?",
  "Ada alat perlu servis?",
  "Siapa paling banyak mata?",
];

/** Pagi, petang or malam, by Malaysia time. */
function partOfDay() {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Kuala_Lumpur" }).format(new Date()));
  return h < 12 ? "pagi" : h < 19 ? "petang" : "malam";
}

/** "Hari ini", "Semalam" or a short date, by Malaysia time. */
function dayLabel(iso: string) {
  const day = myDate(0, new Date(iso));
  const ago = -daysUntil(day);
  if (ago <= 0) return "Hari ini";
  if (ago === 1) return "Semalam";
  return new Intl.DateTimeFormat("ms-MY", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "long" }).format(new Date(iso));
}

const STATE_LABEL: Record<OrbState, string> = {
  idle: "Sedia", listen: "Mendengar", think: "Berfikir", speak: "Bercakap",
};

export function TuahConsole() {
  const { speaker, locked, askPin, api, reloadMembers } = useFamily();
  const [status, setStatus] = useState<Status | null>(null);
  const [orb, setOrb] = useState<OrbState>("idle");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [loadedFor, setLoadedFor] = useState<string | null>(null); // whose saved conversation is on screen
  const [confirmClear, setConfirmClear] = useState(false);
  const [newsOpen, setNewsOpen] = useState(false);
  const [info, setInfo] = useState<WallRequest | null>(null);
  const skipScroll = useRef(false);
  const [input, setInput] = useState("");
  const [photo, setPhoto] = useState<string | null>(null); // data URL waiting to be sent
  const photoRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [voiceOn, setVoiceOn] = useState(true);
  const stopRef = useRef<(() => void) | null>(null);
  const idRef = useRef(0);
  const endRef = useRef<HTMLDivElement>(null);

  const speakerId = speaker?.id;
  const loadingHistory = Boolean(speakerId) && loadedFor !== speakerId;
  const shown = loadedFor === speakerId ? turns : [];
  const color = speaker?.avatar_color ?? "#E9B949";
  const ilmu = status?.brain === "ilmu";
  const [noticeTick, setNoticeTick] = useState(0);

  useEffect(() => {
    fetch("/api/status").then((r) => r.json())
      .then((st) => { setStatus(st); setVoiceOn(localStorage.getItem("tuah.voice") !== "off"); })
      .catch(() => setError("Tak dapat sambung ke pelayan Tuah."));
    return () => stopSpeaking();
  }, []);

  // Bring back this person's saved conversation when the screen opens or the speaker changes.
  useEffect(() => {
    if (!speakerId) return;
    let cancelled = false;
    api<{ messages?: SavedMessage[] }>(`/api/tuah/history?memberId=${encodeURIComponent(speakerId)}`, { cache: "no-store" })
      .then(({ ok, data }) => {
        if (cancelled) return;
        skipScroll.current = true; // opening the screen should not jump down past the orb
        setTurns(ok && data.messages ? data.messages.map((m) => fromSaved(m, ++idRef.current)) : []);
      })
      .catch(() => { if (!cancelled) setTurns([]); })
      .finally(() => { if (!cancelled) { setLoadedFor(speakerId); setConfirmClear(false); } });
    return () => { cancelled = true; };
  }, [speakerId, api]);

  useEffect(() => {
    if (skipScroll.current) { skipScroll.current = false; return; }
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns]);

  function toggleVoice() {
    const next = !voiceOn;
    setVoiceOn(next);
    localStorage.setItem("tuah.voice", next ? "on" : "off");
    if (!next) stopSpeaking();
  }

  async function ask(text: string) {
    const img = photo;
    const q = text.trim() || (img ? "Apa dalam gambar ini?" : "");
    if (!q || !speaker) return;
    if (locked) { askPin(); return; }
    setError("");
    setInput("");
    setPhoto(null);
    stopSpeaking();
    setTurns((t) => [...t, { id: ++idRef.current, who: "user", text: q, name: speaker.name, color, image: img ?? undefined, at: new Date().toISOString() }]);
    setOrb("think");
    try {
      const { ok, data } = await api<{ reply: string; tools: string[]; fellBack?: boolean; detail?: boolean; error?: string }>("/api/tuah", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId: speaker.id, text: q, image: img ?? undefined }),
      });
      if (!ok) throw new Error(data.error || "Ralat");
      const wall = img ? undefined : wallFor(q, data.tools ?? [], Boolean(data.detail));
      setTurns((t) => [...t, {
        id: ++idRef.current, who: "tuah", text: data.reply, name: "Tuah", color, tools: data.tools, detail: data.detail, at: new Date().toISOString(), wall,
        note: data.fellBack ? "ILMU tidak dapat dihubungi, guna otak luar talian" : undefined,
      }]);
      if (data.tools?.length) { reloadMembers(); setNoticeTick((n) => n + 1); }
      if (data.tools?.includes("get_news")) setNewsOpen(true);
      else if (wall) setInfo(wall);
      if (voiceOn) {
        setOrb("speak");
        await speak(data.reply, ilmu, speaker.id);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ralat");
    } finally {
      setOrb("idle");
    }
  }

  async function clearHistory() {
    if (!speaker) return;
    setConfirmClear(false);
    const { ok, data } = await api<{ error?: string }>(`/api/tuah/history?memberId=${encodeURIComponent(speaker.id)}`, { method: "DELETE" });
    if (ok) { skipScroll.current = true; setTurns([]); } else setError(data.error || "Tak dapat padam sejarah.");
  }

  async function talk() {
    if (stopRef.current) { stopRef.current(); return; }
    if (!speaker) return;
    if (locked) { askPin(); return; }
    setError("");
    stopSpeaking();
    try {
      if (ilmu && canRecord()) {
        const rec = await recordAudio();
        stopRef.current = rec.stop;
        setOrb("listen");
        const blob = await rec.result;
        stopRef.current = null;
        setOrb("think");
        const form = new FormData();
        form.append("audio", blob, "ucapan.webm");
        form.append("memberId", speaker.id);
        const res = await fetch("/api/tuah/listen", { method: "POST", body: form });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Tak dapat dengar.");
        if (data.text) await ask(data.text); else setOrb("idle");
        return;
      }
      if (!canBrowserListen()) {
        setError("Pelayar ini tidak menyokong suara. Taip soalan di bawah, atau guna Chrome.");
        return;
      }
      const l = browserListen();
      stopRef.current = l.stop;
      setOrb("listen");
      const text = await l.result;
      stopRef.current = null;
      if (text) await ask(text);
      else { setOrb("idle"); setError("Tuah tak dengar apa-apa. Cuba lagi."); }
    } catch (e) {
      stopRef.current = null;
      setOrb("idle");
      const msg = e instanceof Error ? e.message : "";
      setError(msg === "not-allowed" || msg.includes("Permission")
        ? "Benarkan akses mikrofon untuk bercakap dengan Tuah."
        : msg || "Ralat mikrofon.");
    }
  }

  const listening = orb === "listen";
  const busy = orb === "think" || loadingHistory;

  return (
    <main className="songket mx-auto flex min-h-screen max-w-3xl flex-col px-4 pb-24 pt-4 sm:px-6">
      {newsOpen && <NewsWall topic={null} onClose={() => setNewsOpen(false)} />}
      {info && <InfoWall key={`${info.kind}:${info.q}`} request={info} onClose={() => setInfo(null)} />}
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <h1 className="text-2xl font-extrabold tracking-tight">TUAH</h1>
          <span className="hidden text-sm text-tx3 sm:inline">pembantu keluarga</span>
        </div>
        <div className="flex items-center gap-2">
          {status && (
            <span
              className={`whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold ${ilmu ? "border-holo/40 text-holo" : "border-edge text-tx2"}`}
              title={ilmu ? "Otak, pendengaran dan suara guna ILMU" : "Otak luar talian + suara pelayar. Tambah ILMU_API_KEY untuk ILMU."}
            >
              Otak: {ilmu ? "ILMU" : "Luar talian"}
            </span>
          )}
          <button
            onClick={toggleVoice}
            className="glass whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold text-tx2"
            aria-pressed={voiceOn}
          >
            Suara {voiceOn ? "on" : "off"}
          </button>
        </div>
      </header>

      <SpeakerPicker />
      <Announcements ilmu={ilmu} voiceOn={voiceOn} refresh={noticeTick} />

      <button
        onClick={() => ask(`Taklimat ${partOfDay()} untuk saya`)}
        disabled={busy || !speaker}
        className="hud mt-4 flex min-h-14 w-full items-center gap-3 rounded-2xl border border-holo/30 bg-holo/[0.05] px-4 text-left disabled:opacity-50"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-holo/15 text-lg" aria-hidden>
          {partOfDay() === "malam" ? "☾" : "☀"}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold">Taklimat {partOfDay()}</span>
          <span className="block truncate text-xs text-tx3">Cuaca, solat, tugasan dan dapur, dalam satu minit</span>
        </span>
        <span className="font-mono text-xs text-holo">MAIN ▸</span>
      </button>

      <section className="relative mx-auto mt-2 aspect-square w-full max-w-[360px]">
        <button
          onClick={talk}
          disabled={busy || !speaker}
          className="absolute inset-0 rounded-full disabled:cursor-wait"
          aria-label={listening ? "Berhenti mendengar" : "Tekan untuk bercakap dengan Tuah"}
        >
          <Orb state={orb} color={color} className="size-full" label={`Tuah: ${STATE_LABEL[orb]}`} />
        </button>
      </section>

      <div className="text-center" aria-live="polite">
        <p className="text-sm font-medium text-holo">{STATE_LABEL[orb]}{speaker && orb === "listen" ? ` ${speaker.name}` : ""}</p>
        <p className="mt-1 text-sm text-tx3">
          {locked ? "Log masuk dengan PIN untuk bercakap dengan Tuah."
            : listening ? "Tekan orb sekali lagi bila habis bercakap." : "Tekan orb dan bercakap, atau taip di bawah."}
        </p>
        {error && <p className="mt-2 text-sm text-bad" role="alert">{error}</p>}
      </div>

      <section aria-label="Perbualan" className="mt-4 flex flex-1 flex-col gap-3">
        {shown.length > 0 && (
          <div className="flex items-center justify-end gap-2 text-xs text-tx3">
            {confirmClear ? (
              <>
                <span>Padam semua perbualan anda dengan Tuah?</span>
                <button onClick={clearHistory} className="min-h-11 rounded-full px-3 font-semibold text-bad">Padam</button>
                <button onClick={() => setConfirmClear(false)} className="min-h-11 rounded-full px-3 font-semibold text-tx2">Batal</button>
              </>
            ) : (
              <button onClick={() => setConfirmClear(true)} className="min-h-11 rounded-full px-3 font-semibold hover:text-tx2">
                Padam sejarah
              </button>
            )}
          </div>
        )}
        {shown.length === 0 && !loadingHistory && (
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:justify-center sm:overflow-visible sm:px-0">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                onClick={() => ask(s)}
                disabled={busy || !speaker}
                className="glass shrink-0 whitespace-nowrap rounded-full px-3 py-2 text-sm text-tx2 hover:text-tx disabled:opacity-50"
              >
                {s}
              </button>
            ))}
          </div>
        )}
        {shown.map((t, i) => (
          <Fragment key={t.id}>
            {t.at && (i === 0 || !shown[i - 1].at || dayLabel(shown[i - 1].at!) !== dayLabel(t.at)) && (
              <p className="my-1 text-center font-mono text-[10px] uppercase tracking-[0.25em] text-tx3">{dayLabel(t.at)}</p>
            )}
            {t.detail ? <DetailCard turn={t} /> : (
          <div className={`rise flex ${t.who === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[85%] rounded-2xl px-4 py-3 ${t.who === "user" ? "bg-white/8" : "glass"}`}
              style={t.who === "user" ? { borderLeft: `3px solid ${t.color || color}` } : undefined}
            >
              <p className="mb-0.5 text-xs font-semibold" style={{ color: t.who === "user" ? t.color || color : "var(--holo)" }}>
                {t.name || speaker?.name}
              </p>
              {t.image && (
                // eslint-disable-next-line @next/next/no-img-element -- a local data URL, never stored
                <img src={t.image} alt="Gambar yang dihantar" className="mb-2 max-h-48 rounded-xl object-cover" />
              )}
              <p className="leading-relaxed">{t.text}</p>
              {t.note && <p className="mt-1 text-xs text-warn">{t.note}</p>}
            </div>
          </div>
            )}
            {t.who === "tuah" && t.tools?.includes("get_news") && (
              <button onClick={() => setNewsOpen(true)} className="-mt-1 self-start rounded-full border border-holo/40 px-3 py-1.5 font-mono text-xs text-holo hover:bg-holo/10">
                ▦ Buka paparan berita
              </button>
            )}
            {t.who === "tuah" && t.wall && (
              <button onClick={() => setInfo(t.wall!)} className="-mt-1 self-start rounded-full border border-holo/40 px-3 py-1.5 font-mono text-xs text-holo hover:bg-holo/10">
                ▦ Buka paparan {t.wall.kind === "recipe" ? "resipi" : "maklumat"}
              </button>
            )}
          </Fragment>
        ))}
        <div ref={endRef} />
      </section>

      <form
        onSubmit={(e) => { e.preventDefault(); ask(input); }}
        className="glass sticky bottom-20 mt-4 rounded-3xl p-1.5"
      >
        {photo && (
          <div className="flex items-center gap-3 px-2 pb-2 pt-1">
            {/* eslint-disable-next-line @next/next/no-img-element -- local preview */}
            <img src={photo} alt="Gambar untuk Tuah" className="size-14 rounded-xl object-cover" />
            <p className="min-w-0 flex-1 text-xs text-tx2">Tanya tentang gambar ini, atau tekan Hantar.</p>
            <button type="button" onClick={() => setPhoto(null)} aria-label="Buang gambar"
              className="grid size-11 place-items-center rounded-full text-lg text-tx3 hover:text-tx">×</button>
          </div>
        )}
        <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => photoRef.current?.click()}
          disabled={busy || !speaker}
          aria-label="Hantar gambar kepada Tuah"
          className="grid size-11 shrink-0 place-items-center rounded-full text-tx2 hover:bg-white/5 hover:text-tx disabled:opacity-40"
        >
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" />
          </svg>
        </button>
        <input
          ref={photoRef} type="file" accept="image/*" className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) setPhoto(await toDataUrl(await shrink(f, 1280, 0.8)));
          }}
        />
        <label htmlFor="q" className="sr-only">Tanya Tuah</label>
        <input
          id="q"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={photo ? "Apa ni? Boleh masak apa?" : speaker ? `Tanya Tuah, ${speaker.name}...` : "Tanya Tuah..."}
          className="min-w-0 flex-1 bg-transparent py-2 text-tx outline-none placeholder:text-tx3"
          maxLength={500}
          autoComplete="off"
        />
        <button
          type="submit"
          disabled={busy || (!input.trim() && !photo)}
          className="min-h-11 shrink-0 rounded-full bg-gold px-5 text-sm font-bold text-[#1a0a12] disabled:opacity-40"
        >
          Hantar
        </button>
        </div>
      </form>
    </main>
  );
}

const RECIPE_RE = /\b(resipi|masak|memasak|masakan|cara buat|recipe|cook)\b/i;
const SMALL_TALK_RE = /^(hai|hi|helo|hello|assalamualaikum|salam|terima kasih|thanks|apa khabar|tq|ok)\b/i;

/** Which JARVIS wall an answer opens: a recipe, a general question, or none (family data, chit-chat). */
function wallFor(q: string, tools: string[], detail: boolean): WallRequest | undefined {
  if (tools.includes("get_news")) return undefined;
  if (tools.includes("suggest_recipes") || (RECIPE_RE.test(q) && !tools.some((t) => t !== "suggest_recipes"))) return { kind: "recipe", q };
  if (detail && !tools.length && !SMALL_TALK_RE.test(q.trim()) && q.trim().split(/\s+/).length >= 2) return { kind: "knowledge", q };
  return undefined;
}

/** JARVIS-style answer: the main answer large, the details as readout lines, then the sources. */
function DetailCard({ turn }: { turn: Turn }) {
  const [main, ...rest] = sentences(turn.text);
  return (
    <div className="rise flex justify-start">
      <div className="hud relative w-full max-w-[92%] overflow-hidden rounded-2xl border border-holo/30 bg-holo/[0.04] px-4 py-3">
        <p className="mb-1.5 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.25em] text-holo">
          <span className="size-1.5 animate-pulse rounded-full bg-holo" /> Tuah · Analisis
        </p>
        <p className="text-lg font-semibold leading-snug">{main}</p>
        {rest.length > 0 && (
          <ul className="mt-2 flex flex-col gap-1.5 border-l border-holo/30 pl-3 text-sm leading-relaxed text-tx2">
            {rest.map((s, i) => <li key={i}>{s}</li>)}
          </ul>
        )}
        <p className="mt-3 flex flex-wrap gap-1.5">
          {sourcesOf(turn.tools).map((s) => (
            <span key={s} className="rounded-full border border-edge px-2 py-0.5 font-mono text-[10px] text-tx3">{s}</span>
          ))}
        </p>
        {turn.note && <p className="mt-1 text-xs text-warn">{turn.note}</p>}
      </div>
    </div>
  );
}

/** A saved message as a turn. Photos are never stored, so a photo question shows only its text. */
function fromSaved(m: SavedMessage, id: number): Turn {
  const mine = m.role === "user";
  return {
    id, who: mine ? "user" : "tuah", name: mine ? "" : "Tuah", color: "", tools: m.tools, at: m.at,
    text: m.text.startsWith("[gambar] ") ? `Gambar: ${m.text.slice(9)}` : m.text,
  };
}

function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
}
