"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

export type Member = { id: string; name: string; role: "admin" | "member" | "child"; avatar_color: string; points: number };
type PinState = { parent: boolean; pinSet: boolean; unlocked: boolean };

type FamilyCtx = {
  ready: boolean;
  members: Member[];
  speaker: Member | null;
  /** Parent who has not unlocked with the PIN on this device. */
  locked: boolean;
  pick: (id: string) => void;
  reloadMembers: () => Promise<void>;
  askPin: () => void;
  lock: () => Promise<void>;
  /** fetch JSON; opens the PIN dialog if the server says a PIN is needed. */
  api: <T = Record<string, unknown>>(url: string, init?: RequestInit) => Promise<{ ok: boolean; status: number; data: T }>;
};

const Ctx = createContext<FamilyCtx | null>(null);

export function useFamily() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useFamily outside FamilyProvider");
  return c;
}

export function FamilyProvider({ children }: { children: React.ReactNode }) {
  const [members, setMembers] = useState<Member[]>([]);
  const [speakerId, setSpeakerId] = useState("");
  const [pin, setPin] = useState<PinState | null>(null);
  const [dialog, setDialog] = useState(false);
  const [ready, setReady] = useState(false);

  const speaker = members.find((m) => m.id === speakerId) ?? members[0] ?? null;

  const reloadMembers = useCallback(async () => {
    const res = await fetch("/api/family");
    const data = await res.json();
    setMembers(data.members);
  }, []);

  useEffect(() => {
    (async () => {
      const res = await fetch("/api/family");
      const data = await res.json();
      const ms = data.members as Member[];
      setMembers(ms);
      const saved = localStorage.getItem("tuah.speaker");
      setSpeakerId(ms.some((m) => m.id === saved) ? saved! : ms[0]?.id ?? "");
      setReady(true);
    })().catch(() => setReady(true));
  }, []);

  const applyPin = useCallback((st: PinState | null) => {
    if (!st) return;
    setPin(st);
    if (st.parent && !st.unlocked) setDialog(true);
  }, []);

  const checkPin = useCallback(async (id: string) => applyPin(await fetchPin(id)), [applyPin]);

  const speakerKey = speaker?.id ?? "";
  useEffect(() => {
    if (!speakerKey) return;
    let alive = true;
    fetchPin(speakerKey).then((st) => alive && applyPin(st));
    return () => { alive = false; };
  }, [speakerKey, applyPin]);

  const pick = useCallback((id: string) => {
    setPin(null);
    setDialog(false);
    setSpeakerId(id);
    localStorage.setItem("tuah.speaker", id);
  }, []);

  const lock = useCallback(async () => {
    await fetch("/api/pin", { method: "DELETE" });
    if (speaker) await checkPin(speaker.id);
  }, [speaker, checkPin]);

  const api = useCallback(async <T,>(url: string, init?: RequestInit) => {
    const res = await fetch(url, init);
    const data = (await res.json().catch(() => ({}))) as T & { needPin?: boolean };
    if (res.status === 401 && data.needPin) {
      setPin((p) => (p ? { ...p, unlocked: false } : { parent: true, pinSet: true, unlocked: false }));
      setDialog(true);
    }
    return { ok: res.ok, status: res.status, data };
  }, []);

  const locked = Boolean(pin?.parent && !pin.unlocked);

  const value = useMemo<FamilyCtx>(() => ({
    ready, members, speaker, locked, pick, reloadMembers, api, lock, askPin: () => setDialog(true),
  }), [ready, members, speaker, locked, pick, reloadMembers, api, lock]);

  return (
    <Ctx.Provider value={value}>
      {children}
      {dialog && speaker && pin?.parent && (
        <PinDialog
          key={speaker.id}
          member={speaker}
          firstTime={!pin.pinSet}
          onClose={() => setDialog(false)}
          onUnlocked={() => { setPin({ parent: true, pinSet: true, unlocked: true }); setDialog(false); }}
        />
      )}
    </Ctx.Provider>
  );
}

async function fetchPin(id: string): Promise<PinState | null> {
  const res = await fetch(`/api/pin?memberId=${encodeURIComponent(id)}`).catch(() => null);
  return res?.ok ? ((await res.json()) as PinState) : null;
}

function PinDialog({ member, firstTime, onClose, onUnlocked }: {
  member: Member; firstTime: boolean; onClose: () => void; onUnlocked: () => void;
}) {
  const [pin, setPinValue] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!/^\d{4,6}$/.test(pin)) return setError("PIN mesti 4 hingga 6 nombor.");
    if (firstTime && pin !== confirm) return setError("PIN tidak sama. Cuba lagi.");
    setBusy(true);
    const res = await fetch("/api/pin", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberId: member.id, pin }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.ok && data.ok) onUnlocked();
    else { setError(data.error || "PIN salah."); setPinValue(""); }
  }

  const field = "w-full rounded-xl border border-edge bg-white/5 px-4 py-3 text-center font-mono text-2xl tracking-[0.5em] text-tx outline-none focus:border-gold";

  return (
    <dialog
      ref={ref}
      onCancel={onClose}
      onClose={onClose}
      aria-labelledby="pin-title"
      className="m-auto w-[min(92vw,360px)] rounded-3xl border border-edge bg-g1 p-6 text-tx backdrop:bg-black/70"
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div>
          <h2 id="pin-title" className="text-xl font-bold">
            {firstTime ? "Tetapkan PIN ibu bapa" : `PIN ${member.name}`}
          </h2>
          <p className="mt-1 text-sm text-tx2">
            {firstTime
              ? "Mak dan Ayah guna PIN ini untuk buka Tuah. Anak-anak tidak perlukan PIN."
              : "Masukkan PIN ibu bapa untuk teruskan."}
          </p>
        </div>
        <label className="sr-only" htmlFor="pin">PIN</label>
        <input
          id="pin" type="password" inputMode="numeric" autoComplete="off" maxLength={6} autoFocus
          value={pin} onChange={(e) => setPinValue(e.target.value.replace(/\D/g, ""))} className={field}
        />
        {firstTime && (
          <>
            <label className="-mb-2 text-sm text-tx2" htmlFor="pin2">Ulang PIN</label>
            <input
              id="pin2" type="password" inputMode="numeric" autoComplete="off" maxLength={6}
              value={confirm} onChange={(e) => setConfirm(e.target.value.replace(/\D/g, ""))} className={field}
            />
          </>
        )}
        {error && <p className="text-sm text-bad" role="alert">{error}</p>}
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="min-h-11 flex-1 rounded-full border border-edge text-sm font-semibold text-tx2">
            Tukar orang
          </button>
          <button type="submit" disabled={busy} className="min-h-11 flex-1 rounded-full bg-gold text-sm font-bold text-[#1a0a12] disabled:opacity-50">
            {firstTime ? "Simpan PIN" : "Buka"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
