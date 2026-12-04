"use client";

import { useEffect, useRef } from "react";

export type OrbState = "idle" | "listen" | "think" | "speak";

const GOLD = "#e9b949";
const GOLD2 = "#ffd98a";
const HOLO = "#7ef0df";

function rgba(hex: string, a: number) {
  const n = parseInt(hex.replace("#", ""), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/**
 * Tuah's orb (canvas): tick ring, songket diamond ring, arcs, listen ripples, speak bars, core star.
 * Tinted by the speaker's colour. Pauses off-screen and respects reduced motion.
 */
export function Orb({ state, color, className, label }: { state: OrbState; color: string; className?: string; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const st = useRef({ state, color });
  const redraw = useRef<() => void>(() => {});

  useEffect(() => {
    st.current = { state, color };
    redraw.current();
  }, [state, color]);

  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext("2d")!;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let W = 0, H = 0, R = 0, dpr = 1, visible = true, raf = 0;
    const t0 = performance.now();
    const parts = Array.from({ length: 46 }, (_, i) => ({
      a: i * 2.39, r: 0.5 + ((i * 37) % 40) / 100, s: (0.08 + ((i * 13) % 10) / 60) * (i % 2 ? 1 : -1),
      z: 0.6 + (i % 3) * 0.5, o: 0.25 + (i % 4) * 0.15, h: i % 5 === 0,
    }));

    function size() {
      dpr = Math.min(2, devicePixelRatio || 1);
      W = cv.clientWidth; H = cv.clientHeight;
      cv.width = Math.max(1, W * dpr); cv.height = Math.max(1, H * dpr);
      R = Math.min(W, H) / 2;
    }

    function draw(now: number) {
      const t = reduce ? 1.2 : (now - t0) / 1000;
      const { state: s, color: c } = st.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      if (!R) return;
      const cx = W / 2, cy = H / 2;

      let g = ctx.createRadialGradient(cx, cy, R * 0.1, cx, cy, R);
      g.addColorStop(0, rgba(c, 0.32)); g.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

      ctx.save(); ctx.translate(cx, cy); ctx.rotate(t * 0.05);
      ctx.strokeStyle = "rgba(255,225,180,.26)"; ctx.lineWidth = 1;
      for (let i = 0; i < 120; i++) {
        const a = (i / 120) * Math.PI * 2, l = i % 10 === 0 ? R * 0.05 : R * 0.022;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * R * 0.92, Math.sin(a) * R * 0.92);
        ctx.lineTo(Math.cos(a) * (R * 0.92 - l), Math.sin(a) * (R * 0.92 - l));
        ctx.stroke();
      }
      ctx.restore();

      ctx.save(); ctx.translate(cx, cy); ctx.rotate(-t * (s === "think" ? 0.9 : 0.15));
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2, d = R * 0.048;
        ctx.save(); ctx.translate(Math.cos(a) * R * 0.74, Math.sin(a) * R * 0.74); ctx.rotate(a);
        ctx.beginPath(); ctx.moveTo(0, -d); ctx.lineTo(d * 0.7, 0); ctx.lineTo(0, d); ctx.lineTo(-d * 0.7, 0); ctx.closePath();
        ctx.strokeStyle = rgba(GOLD, 0.8); ctx.lineWidth = 1.2; ctx.stroke();
        if (i % 2 === 0) { ctx.fillStyle = rgba(GOLD, 0.35); ctx.fill(); }
        ctx.restore();
      }
      ctx.restore();

      ctx.save(); ctx.translate(cx, cy); ctx.lineCap = "round";
      const as = s === "think" ? 2.6 : 0.45;
      for (let k = 0; k < 3; k++) {
        ctx.rotate(t * as * (k % 2 ? -1 : 1) * (1 + k * 0.3));
        ctx.beginPath(); ctx.arc(0, 0, R * (0.55 + k * 0.05), 0, Math.PI * (0.35 + k * 0.18));
        ctx.strokeStyle = rgba(s === "idle" ? GOLD2 : HOLO, 0.65 - k * 0.17); ctx.lineWidth = 2.2; ctx.stroke();
      }
      ctx.restore();

      if (s === "listen") {
        for (let k = 0; k < 3; k++) {
          const p = (t * 0.55 + k / 3) % 1;
          ctx.beginPath(); ctx.arc(cx, cy, R * (0.3 + p * 0.58), 0, Math.PI * 2);
          ctx.strokeStyle = rgba(HOLO, (1 - p) * 0.55); ctx.lineWidth = 2; ctx.stroke();
        }
      }
      if (s === "speak") {
        ctx.save(); ctx.translate(cx, cy); ctx.lineCap = "round";
        for (let i = 0; i < 72; i++) {
          const a = (i / 72) * Math.PI * 2;
          const v = 0.5 + 0.5 * Math.sin(t * 6 + i * 0.7) * Math.sin(t * 2.3 + i * 0.23);
          const r0 = R * 0.31, r1 = r0 + R * (0.03 + 0.15 * v);
          ctx.beginPath(); ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
          ctx.strokeStyle = rgba(c, 0.9); ctx.lineWidth = 2.2; ctx.stroke();
        }
        ctx.restore();
      }

      const pulse = s === "idle" ? 0.035 * Math.sin(t * 1.6) : s === "listen" ? 0.06 * Math.sin(t * 5)
        : s === "speak" ? 0.05 * Math.sin(t * 9) : 0.02 * Math.sin(t * 3);
      const cr = R * 0.24 * (1 + pulse);
      g = ctx.createRadialGradient(cx - cr * 0.35, cy - cr * 0.4, cr * 0.1, cx, cy, cr);
      g.addColorStop(0, "#fff4d6");
      g.addColorStop(0.45, s === "think" ? "#9ef5e8" : GOLD2);
      g.addColorStop(1, s === "think" ? "#1f8f96" : "#9a6508");
      ctx.save(); ctx.shadowColor = rgba(s === "think" ? HOLO : c, 0.85); ctx.shadowBlur = R * 0.3;
      ctx.beginPath(); ctx.arc(cx, cy, cr, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill(); ctx.restore();

      ctx.save(); ctx.translate(cx, cy); ctx.rotate(t * 0.3); ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2, rr = i % 2 ? cr * 0.3 : cr * 0.62;
        ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath(); ctx.strokeStyle = "rgba(70,30,8,.5)"; ctx.lineWidth = 1.4; ctx.stroke(); ctx.restore();

      for (const p of parts) {
        const a = p.a + t * p.s;
        ctx.fillStyle = rgba(p.h ? HOLO : GOLD2, p.o);
        ctx.beginPath(); ctx.arc(cx + Math.cos(a) * R * p.r, cy + Math.sin(a) * R * p.r * 0.97, p.z, 0, 7); ctx.fill();
      }
    }

    const loop = (now: number) => { draw(now); if (!reduce && visible) raf = requestAnimationFrame(loop); };
    redraw.current = () => { if (reduce) draw(performance.now()); };
    const ro = new ResizeObserver(() => { size(); draw(performance.now()); });
    ro.observe(cv);
    const io = new IntersectionObserver((es) => {
      visible = es[0].isIntersecting;
      cancelAnimationFrame(raf);
      if (visible && !reduce) raf = requestAnimationFrame(loop);
    });
    io.observe(cv);
    return () => { ro.disconnect(); io.disconnect(); cancelAnimationFrame(raf); };
  }, []);

  return <canvas ref={ref} className={className} role="img" aria-label={label} />;
}
