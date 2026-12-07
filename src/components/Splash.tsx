"use client";

import { useEffect, useState } from "react";

const KEY = "tuah.splash";

/** Runs before paint: hides the splash if it already played in this browser tab. */
export const SPLASH_SEEN_SCRIPT =
  `try{if(sessionStorage.getItem("${KEY}"))document.documentElement.dataset.splash="seen"}catch(e){}`;
const LETTERS = ["T", "U", "A", "H"];

/**
 * Opening animation, once per visit (sessionStorage): rings and a songket diamond spin up,
 * TUAH resolves out of a blur, a scan line passes, then it fades into the app. Tap to skip.
 */
export function Splash() {
  const [phase, setPhase] = useState<"show" | "out" | "gone">("show");

  useEffect(() => {
    // Seen already this visit: the inline script in the layout hid it before first paint.
    const seen = Boolean(sessionStorage.getItem(KEY));
    sessionStorage.setItem(KEY, "1");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t1 = setTimeout(() => setPhase("out"), seen ? 0 : reduce ? 700 : 2600);
    const t2 = setTimeout(() => setPhase("gone"), seen ? 0 : reduce ? 1000 : 3200);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);

  if (phase === "gone") return null;

  return (
    <div
      role="presentation"
      onClick={() => { setPhase("out"); setTimeout(() => setPhase("gone"), 500); }}
      className={`splash fixed inset-0 z-[100] grid place-items-center overflow-hidden bg-g0 ${phase === "out" ? "splash-out" : ""}`}
    >
      <div className="splash-grid absolute inset-0" />
      <div className="relative grid place-items-center">
        <svg viewBox="0 0 200 200" className="splash-rings absolute h-[min(88vw,420px)] w-[min(88vw,420px)]" aria-hidden>
          <circle cx="100" cy="100" r="92" className="ring r1" />
          <circle cx="100" cy="100" r="78" className="ring r2" />
          <circle cx="100" cy="100" r="64" className="ring r3" />
          <g className="diamond">
            <rect x="72" y="72" width="56" height="56" transform="rotate(45 100 100)" />
            <rect x="80" y="80" width="40" height="40" transform="rotate(45 100 100)" />
          </g>
        </svg>
        <div className="splash-core absolute h-24 w-24 rounded-full" aria-hidden />
        <h1 className="relative flex gap-[0.18em] font-display text-6xl font-extrabold text-tx" aria-label="TUAH">
          {LETTERS.map((l, i) => (
            <span key={l} className="splash-letter" style={{ animationDelay: `${0.5 + i * 0.12}s` }}>{l}</span>
          ))}
        </h1>
      </div>
      <div className="absolute bottom-[18%] flex flex-col items-center gap-3">
        <p className="splash-sub font-mono text-xs uppercase tracking-[0.35em] text-tx2">Pembantu Suara Keluarga</p>
        <div className="h-[2px] w-40 overflow-hidden rounded-full bg-white/10">
          <div className="splash-bar h-full bg-gradient-to-r from-holo to-gold" />
        </div>
        <p className="splash-sub font-mono text-[10px] tracking-[0.3em] text-tx3">DIKUASAKAN OLEH ILMU</p>
      </div>
      <div className="splash-scan absolute inset-x-0 h-24" aria-hidden />
    </div>
  );
}
