"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Orb, type OrbState } from "./Orb";
import {
  browserListen, canBrowserListen, canRecord, recordAudio, speak, stopSpeaking,
} from "@/lib/client/speech";

type Member = { id: string; name: string; role: string; avatar_color: string; points: number };
type Status = { brain: "ilmu" | "offline"; speech: "ilmu" | "browser"; store: string };
type Turn = { id: number; who: "user" | "tuah"; text: string; name: string; color: string; tools?: string[]; note?: string };

const SUGGESTIONS = [
  "Apa cerita hari ini?",
  "Apa tugasan saya?",
  "Dah siap sapu lantai",
  "Apa yang hampir habis di dapur?",
  "Tambah gula dan tepung dalam senarai",
  "Ada alat perlu servis?",
  "Siapa paling banyak mata?",
];

const STATE_LABEL: Record<OrbState, string> = {
  idle: "Sedia", listen: "Mendengar", think: "Berfikir", speak: "Bercakap",
};

export function TuahConsole() {
  const [members, setMembers] = useState<Member[]>([]);
  const [status, setStatus] = useState<Status | null>(null);
  const [speakerId, setSpeakerId] = useState<string>("");
  const [orb, setOrb] = useState<OrbState>("idle");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [voiceOn, setVoiceOn] = useState(true);
  const stopRef = useRef<(() => void) | null>(null);
  const idRef = useRef(0);
  const endRef = useRef<HTMLDivElement>(null);

  const speaker = members.find((m) => m.id === speakerId) ?? members[0];
  const color = speaker?.avatar_color ?? "#E9B949";
  const ilmu = status?.brain === "ilmu";

  const loadFamily = useCallback(async () => {
    const res = await fetch("/api/family");
    const data = await res.json();
    setMembers(data.members);
    return data.members as Member[];
  }, []);

  useEffect(() => {
    (async () => {
      const [ms, st] = await Promise.all([loadFamily(), fetch("/api/status").then((r) => r.json())]);
      setStatus(st);
      const saved = localStorage.getItem("tuah.speaker");
      setSpeakerId(ms.some((m) => m.id === saved) ? saved! : ms[0]?.id ?? "");
      setVoiceOn(localStorage.getItem("tuah.voice") !== "off");
    })().catch(() => setError("Tak dapat sambung ke pelayan Tuah."));
    return () => stopSpeaking();
  }, [loadFamily]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [turns]);

  function pick(id: string) {
    setSpeakerId(id);
    localStorage.setItem("tuah.speaker", id);
  }

  function toggleVoice() {
    const next = !voiceOn;
    setVoiceOn(next);
    localStorage.setItem("tuah.voice", next ? "on" : "off");
    if (!next) stopSpeaking();
  }

  async function ask(text: string) {
    const q = text.trim();
    if (!q || !speaker) return;
    setError("");
    setInput("");
    stopSpeaking();
    setTurns((t) => [...t, { id: ++idRef.current, who: "user", text: q, name: speaker.name, color }]);
    setOrb("think");
    try {
      const res = await fetch("/api/tuah", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId: speaker.id, text: q }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Ralat");
      setTurns((t) => [...t, {
        id: ++idRef.current, who: "tuah", text: data.reply, name: "Tuah", color, tools: data.tools,
        note: data.fellBack ? "ILMU tidak dapat dihubungi, guna otak luar talian" : undefined,
      }]);
      if (data.tools?.length) loadFamily();
      if (voiceOn) {
        setOrb("speak");
        await speak(data.reply, ilmu);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ralat");
    } finally {
      setOrb("idle");
    }
  }

  async function talk() {
    if (stopRef.current) { stopRef.current(); return; }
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
  const busy = orb === "think";

  return (
    <main className="songket mx-auto flex min-h-screen max-w-3xl flex-col px-4 pb-6 pt-4 sm:px-6">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <h1 className="text-2xl font-extrabold tracking-tight">TUAH</h1>
          <span className="text-sm text-tx3">pembantu keluarga</span>
        </div>
        <div className="flex items-center gap-2">
          {status && (
            <span
              className={`rounded-full border px-3 py-1 text-xs font-semibold ${ilmu ? "border-holo/40 text-holo" : "border-edge text-tx2"}`}
              title={ilmu ? "Otak, pendengaran dan suara guna ILMU" : "Otak luar talian + suara pelayar. Tambah ILMU_API_KEY untuk ILMU."}
            >
              Otak: {ilmu ? "ILMU" : "Luar talian"}
            </span>
          )}
          <button
            onClick={toggleVoice}
            className="glass rounded-full px-3 py-1 text-xs font-semibold text-tx2"
            aria-pressed={voiceOn}
          >
            Suara {voiceOn ? "on" : "off"}
          </button>
        </div>
      </header>

      <section aria-label="Siapa bercakap" className="mt-4">
        <p className="mb-2 text-sm text-tx3">Hai, siapa tu?</p>
        <div className="flex flex-wrap gap-2">
          {members.map((m) => (
            <button
              key={m.id}
              onClick={() => pick(m.id)}
              aria-pressed={m.id === speaker?.id}
              className={`flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors ${
                m.id === speaker?.id ? "bg-white/10" : "border-edge bg-glass text-tx2 hover:text-tx"
              }`}
              style={m.id === speaker?.id ? { borderColor: m.avatar_color, color: m.avatar_color } : undefined}
            >
              <span className="size-2.5 rounded-full" style={{ background: m.avatar_color }} />
              {m.name}
              <span className="font-mono text-xs opacity-70">{m.points}</span>
            </button>
          ))}
        </div>
      </section>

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
          {listening ? "Tekan orb sekali lagi bila habis bercakap." : "Tekan orb dan bercakap, atau taip di bawah."}
        </p>
        {error && <p className="mt-2 text-sm text-bad" role="alert">{error}</p>}
      </div>

      <section aria-label="Perbualan" className="mt-4 flex flex-1 flex-col gap-3">
        {turns.length === 0 && (
          <div className="flex flex-wrap justify-center gap-2">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                onClick={() => ask(s)}
                disabled={busy || !speaker}
                className="glass rounded-full px-3 py-2 text-sm text-tx2 hover:text-tx disabled:opacity-50"
              >
                {s}
              </button>
            ))}
          </div>
        )}
        {turns.map((t) => (
          <div key={t.id} className={`rise flex ${t.who === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[85%] rounded-2xl px-4 py-3 ${t.who === "user" ? "bg-white/8" : "glass"}`}
              style={t.who === "user" ? { borderLeft: `3px solid ${t.color}` } : undefined}
            >
              <p className="mb-0.5 text-xs font-semibold" style={{ color: t.who === "user" ? t.color : "var(--holo)" }}>
                {t.name}
              </p>
              <p className="leading-relaxed">{t.text}</p>
              {t.note && <p className="mt-1 text-xs text-warn">{t.note}</p>}
            </div>
          </div>
        ))}
        <div ref={endRef} />
      </section>

      <form
        onSubmit={(e) => { e.preventDefault(); ask(input); }}
        className="glass sticky bottom-3 mt-4 flex items-center gap-2 rounded-full p-1.5 pl-4"
      >
        <label htmlFor="q" className="sr-only">Tanya Tuah</label>
        <input
          id="q"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={speaker ? `Tanya Tuah, ${speaker.name}...` : "Tanya Tuah..."}
          className="min-w-0 flex-1 bg-transparent py-2 text-tx outline-none placeholder:text-tx3"
          maxLength={500}
          autoComplete="off"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="min-h-11 rounded-full bg-gold px-5 text-sm font-bold text-[#1a0a12] disabled:opacity-40"
        >
          Hantar
        </button>
      </form>
    </main>
  );
}
