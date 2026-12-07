"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Login } from "./Login";

export type Member = {
  id: string; name: string; role: "admin" | "member" | "child"; avatar_color: string; points: number; pin_set: boolean;
};

type FamilyCtx = {
  ready: boolean;
  members: Member[];
  /** The person signed in on this device. */
  speaker: Member | null;
  /** Nobody is signed in (the login screen is showing). */
  locked: boolean;
  /** Switch to another family member: asks for their PIN. */
  pick: (id: string) => void;
  reloadMembers: () => Promise<void>;
  askPin: () => void;
  /** Sign out on this device. */
  lock: () => Promise<void>;
  /** A parent clears someone's PIN. */
  resetPin: (id: string) => Promise<{ ok: boolean; error?: string }>;
  /** fetch JSON; shows the login screen if the server says the session ended. */
  api: <T = Record<string, unknown>>(url: string, init?: RequestInit) => Promise<{ ok: boolean; status: number; data: T }>;
};

const Ctx = createContext<FamilyCtx | null>(null);
const IDLE_MS = 10 * 60_000;

export function useFamily() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useFamily outside FamilyProvider");
  return c;
}

export function FamilyProvider({ children }: { children: React.ReactNode }) {
  const [members, setMembers] = useState<Member[]>([]);
  const [me, setMe] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  /** Switching person: whose PIN pad is open over the app. */
  const [switchTo, setSwitchTo] = useState<string | null>(null);

  const speaker = members.find((m) => m.id === me) ?? null;

  const reloadMembers = useCallback(async () => {
    const data = await fetch("/api/family", { cache: "no-store" }).then((r) => r.json());
    setMembers(data.members);
  }, []);

  useEffect(() => {
    (async () => {
      const [fam, pin] = await Promise.all([
        fetch("/api/family", { cache: "no-store" }).then((r) => r.json()),
        fetch("/api/pin", { cache: "no-store" }).then((r) => r.json()).catch(() => ({ me: null })),
      ]);
      setMembers(fam.members);
      setMe(pin.me);
      setReady(true);
    })().catch(() => setReady(true));
  }, []);

  const lock = useCallback(async () => {
    await fetch("/api/pin", { method: "DELETE" });
    setMe(null);
    setSwitchTo(null);
  }, []);

  // Not "ingat saya" (a shared tablet): sign out after 10 minutes with nobody touching it.
  useEffect(() => {
    if (!me || localStorage.getItem("tuah.remember") !== "0") return;
    let timer = setTimeout(lock, IDLE_MS);
    const poke = () => { clearTimeout(timer); timer = setTimeout(lock, IDLE_MS); };
    const evs = ["pointerdown", "keydown", "scroll"] as const;
    evs.forEach((e) => addEventListener(e, poke, { passive: true }));
    return () => { clearTimeout(timer); evs.forEach((e) => removeEventListener(e, poke)); };
  }, [me, lock]);

  const signedIn = useCallback((id: string, remember: boolean) => {
    localStorage.setItem("tuah.remember", remember ? "1" : "0");
    setMe(id);
    setSwitchTo(null);
    reloadMembers();
  }, [reloadMembers]);

  const pick = useCallback((id: string) => { if (id !== me) setSwitchTo(id); }, [me]);

  const resetPin = useCallback(async (id: string) => {
    const res = await fetch("/api/pin", {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ target: id }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      await reloadMembers();
      if (id === me) setMe(null); // resetting your own PIN signs you out
    }
    return { ok: res.ok, error: data.error };
  }, [me, reloadMembers]);

  const api = useCallback(async <T,>(url: string, init?: RequestInit) => {
    const res = await fetch(url, init);
    const data = (await res.json().catch(() => ({}))) as T & { needPin?: boolean };
    if (res.status === 401 && data.needPin) setMe(null);
    return { ok: res.ok, status: res.status, data };
  }, []);

  const value = useMemo<FamilyCtx>(() => ({
    ready, members, speaker, locked: !speaker, pick, reloadMembers, api, lock, resetPin, askPin: () => setMe(null),
  }), [ready, members, speaker, pick, reloadMembers, api, lock, resetPin]);

  if (!ready) return <div className="min-h-screen bg-g0" aria-busy="true" />;

  return (
    <Ctx.Provider value={value}>
      {speaker ? children : <Login members={members} onSignedIn={signedIn} />}
      {speaker && switchTo && (
        <Login members={members} initial={switchTo} overlay onSignedIn={signedIn} onCancel={() => setSwitchTo(null)} />
      )}
    </Ctx.Provider>
  );
}
