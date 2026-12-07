"use client";

import { useEffect, useState } from "react";
import type { Member } from "./FamilyProvider";

type Props = {
  members: Member[];
  /** Go straight to this person's PIN pad (switching person). */
  initial?: string;
  /** Shown over the app instead of as the whole screen. */
  overlay?: boolean;
  onSignedIn: (id: string, remember: boolean) => void;
  onCancel?: () => void;
};

const ROLE: Record<Member["role"], string> = { admin: "Ibu bapa", member: "Ahli keluarga", child: "Anak" };

/** "Siapa anda?": pick yourself, then your PIN. The first time, you choose your PIN. */
export function Login({ members, initial, overlay = false, onSignedIn, onCancel }: Props) {
  const [who, setWho] = useState<Member | null>(members.find((m) => m.id === initial) ?? null);

  return (
    <div
      className={`songket fixed inset-0 z-50 overflow-y-auto bg-g0 ${overlay ? "bg-g0/95 backdrop-blur" : ""}`}
      role={overlay ? "dialog" : undefined}
      aria-modal={overlay || undefined}
      aria-label="Log masuk"
    >
      <div className="mx-auto flex min-h-full max-w-md flex-col px-5 py-10">
        {who ? (
          <PinPad
            key={who.id}
            member={who}
            onBack={initial ? onCancel : () => setWho(null)}
            onSignedIn={(remember) => onSignedIn(who.id, remember)}
          />
        ) : (
          <>
            <p className="font-mono text-xs uppercase tracking-[0.3em] text-holo">TUAH</p>
            <h1 className="mt-2 font-display text-3xl font-extrabold">Siapa anda?</h1>
            <p className="mt-1 text-sm text-tx3">Pilih nama anda, kemudian masukkan PIN.</p>
            <ul className="mt-8 grid grid-cols-2 gap-3">
              {members.map((m, i) => (
                <li key={m.id}>
                  <button
                    onClick={() => setWho(m)}
                    className="rise glass flex min-h-36 w-full flex-col items-center justify-center gap-3 rounded-3xl p-4 transition-transform active:scale-95"
                    style={{ animationDelay: `${i * 60}ms` }}
                  >
                    <span
                      className="grid size-16 place-items-center rounded-full font-display text-2xl font-extrabold text-[#1a0a12]"
                      style={{ background: m.avatar_color, boxShadow: `0 0 28px ${m.avatar_color}66` }}
                    >
                      {m.name.charAt(0)}
                    </span>
                    <span className="text-center">
                      <span className="block font-bold">{m.name}</span>
                      <span className="block text-xs text-tx3">{m.pin_set ? ROLE[m.role] : "Belum ada PIN"}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {onCancel && (
              <button onClick={onCancel} className="mt-6 min-h-11 text-sm font-semibold text-tx2">Batal</button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function PinPad({ member, onBack, onSignedIn }: {
  member: Member; onBack?: () => void; onSignedIn: (remember: boolean) => void;
}) {
  const creating = !member.pin_set;
  const [pin, setPin] = useState("");
  const [first, setFirst] = useState<string | null>(null); // creating: the PIN typed the first time
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const title = creating ? (first === null ? "Cipta PIN anda" : "Ulang PIN anda") : `Hai ${member.name}`;
  const hint = creating
    ? first === null ? "4 hingga 6 nombor. Jangan beritahu adik-beradik!" : "Taip PIN yang sama sekali lagi."
    : "Masukkan PIN anda.";

  async function submit(value = pin) {
    setError("");
    if (!/^\d{4,6}$/.test(value)) return setError("PIN mesti 4 hingga 6 nombor.");
    if (creating && first === null) { setFirst(value); setPin(""); return; }
    if (creating && value !== first) { setError("PIN tidak sama. Cuba lagi."); setFirst(null); setPin(""); return; }
    setBusy(true);
    const res = await fetch("/api/pin", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberId: member.id, pin: value, remember }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.ok && data.ok) onSignedIn(remember);
    else { setError(data.error || "PIN salah."); setPin(""); }
  }

  const press = (d: string) => { setError(""); setPin((p) => (p.length < 6 ? p + d : p)); };

  // Physical keyboard too.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") setPin((p) => p.slice(0, -1));
      else if (e.key === "Enter") document.getElementById("pin-ok")?.click();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  const key = "grid h-16 place-items-center rounded-2xl border border-edge bg-glass font-display text-2xl font-bold active:scale-95 active:bg-white/10 disabled:opacity-40";

  return (
    <div className="flex flex-1 flex-col items-center">
      <span
        className="grid size-20 place-items-center rounded-full font-display text-3xl font-extrabold text-[#1a0a12]"
        style={{ background: member.avatar_color, boxShadow: `0 0 36px ${member.avatar_color}77` }}
      >
        {member.name.charAt(0)}
      </span>
      <h1 className="mt-4 font-display text-2xl font-extrabold">{title}</h1>
      <p className="mt-1 text-center text-sm text-tx3">{hint}</p>

      <div className="mt-6 flex h-5 gap-3" aria-label={`${pin.length} nombor ditaip`} role="status">
        {Array.from({ length: Math.max(4, pin.length) }, (_, i) => (
          <span key={i} className={`size-3.5 rounded-full border transition-colors ${i < pin.length ? "border-gold bg-gold" : "border-edge"}`} />
        ))}
      </div>
      <p className="mt-3 h-5 text-sm text-bad" role="alert">{error}</p>

      <div className="mt-4 grid w-full max-w-xs grid-cols-3 gap-3">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button key={d} onClick={() => press(d)} className={key} disabled={busy}>{d}</button>
        ))}
        <button onClick={() => setPin((p) => p.slice(0, -1))} className={`${key} text-base`} aria-label="Padam" disabled={busy}>⌫</button>
        <button onClick={() => press("0")} className={key} disabled={busy}>0</button>
        <button id="pin-ok" onClick={() => submit()} disabled={busy || pin.length < 4}
          className="grid h-16 place-items-center rounded-2xl bg-gold font-display text-base font-extrabold text-[#1a0a12] active:scale-95 disabled:opacity-40">
          {busy ? "..." : "OK"}
        </button>
      </div>

      <label className="mt-6 flex min-h-11 items-center gap-2 text-sm text-tx2">
        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="size-4 accent-[var(--gold)]" />
        Ingat saya di peranti ini
      </label>
      <p className="max-w-xs text-center text-xs text-tx3">
        Tablet dikongsi? Buang tanda: Tuah log keluar sendiri selepas 10 minit.
      </p>
      {onBack && (
        <button onClick={onBack} className="mt-4 min-h-11 text-sm font-semibold text-tx2">← Bukan {member.name}</button>
      )}
    </div>
  );
}
