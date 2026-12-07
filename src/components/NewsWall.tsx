"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useFamily } from "./FamilyProvider";

type Article = { title: string; source: string; at: string; link: string };
type Wall = {
  title: string; query: string; articles: Article[];
  stats: { total: number; papers: number; bySource: { name: string; count: number }[]; days: { daysAgo: number; count: number }[]; latest: string | null };
  brief: {
    ringkasan: string; angka: { nilai: string; maksud: string }[];
    kenyataan: { siapa: string; kata: string }[]; berkaitan: string[]; tonton: string[];
  } | null;
  error?: string;
};

const DAY = ["Ahd", "Isn", "Sel", "Rab", "Kha", "Jum", "Sab"];
const dayName = (daysAgo: number) => (daysAgo === 0 ? "Hari ini" : DAY[new Date(Date.now() - daysAgo * 86_400_000).getDay()]);
const ago = (iso: string) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (Number.isNaN(m)) return "";
  if (m < 60) return `${Math.max(1, m)} min lalu`;
  if (m < 24 * 60) return `${Math.round(m / 60)} jam lalu`;
  return `${Math.round(m / 1440)} hari lalu`;
};
const youtube = (q: string) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;

/**
 * JARVIS-style news wall: when someone asks for the news, the main story opens as several
 * panels at once (review, coverage statistics, numbers, who said what, related topics, what
 * to read and watch). Statistics are counted from real articles; the text panels are written
 * by ILMU from those articles' headlines only.
 */
export function NewsWall({ topic: first, onClose }: { topic: string | null; onClose: () => void }) {
  const { speaker, api } = useFamily();
  const [trail, setTrail] = useState<(string | null)[]>([first]);
  const topic = trail[trail.length - 1];
  const [wall, setWall] = useState<Wall | null>(null);
  const [failed, setFailed] = useState("");
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const speakerId = speaker?.id;
  const key = `${speakerId}:${topic ?? ""}`;
  const loading = loadedKey !== key;

  useEffect(() => {
    if (!speakerId) return;
    let cancelled = false;
    const q = new URLSearchParams({ memberId: speakerId, ...(topic ? { topic } : {}) });
    api<Wall>(`/api/news?${q}`, { cache: "no-store" })
      .then(({ ok, data }) => {
        if (cancelled) return;
        if (ok) { setWall(data); setFailed(""); } else setFailed(data.error || "Tak dapat buka berita.");
      })
      .catch(() => { if (!cancelled) setFailed("Tak dapat buka berita."); })
      .finally(() => { if (!cancelled) setLoadedKey(key); });
    return () => { cancelled = true; };
  }, [api, key, speakerId, topic]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  const w = loading ? null : wall;
  const b = w?.brief;
  const maxSource = Math.max(1, ...(w?.stats.bySource.map((s) => s.count) ?? [1]));
  const maxDay = Math.max(1, ...(w?.stats.days.map((d) => d.count) ?? [1]));

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-g0/95 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Paparan berita">
      <header className="flex items-start gap-3 border-b border-holo/20 px-4 py-3 sm:px-6">
        {trail.length > 1 && (
          <button onClick={() => setTrail((t) => t.slice(0, -1))} className="mt-1 rounded-full border border-edge px-3 py-1 text-sm text-tx2 hover:text-tx" aria-label="Kembali ke topik sebelum">
            ←
          </button>
        )}
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.25em] text-holo">
            <span className="size-1.5 animate-pulse rounded-full bg-holo" /> Tuah · Berita {topic ? "· Topik" : "utama"}
          </p>
          <h2 className="mt-1 text-lg font-semibold leading-snug sm:text-xl">
            {w?.title ?? (failed && !loading ? "Berita" : "Mengumpul liputan…")}
          </h2>
          {w && (
            <p className="mt-0.5 font-mono text-xs text-tx3">
              {w.stats.total} artikel · {w.stats.papers} akhbar · carian “{w.query}”{w.stats.latest ? ` · terkini ${ago(w.stats.latest)}` : ""}
            </p>
          )}
        </div>
        <button onClick={onClose} className="rounded-full border border-edge px-3 py-1 text-sm text-tx2 hover:text-tx" aria-label="Tutup paparan berita">✕</button>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
        {failed && !loading ? (
          <p className="rounded-xl border border-bad/40 px-4 py-3 text-sm text-bad">{failed}</p>
        ) : (
          <div className="mx-auto grid max-w-6xl gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Panel n={0} label="Ulasan penuh" className="sm:col-span-2" loading={!w}>
              {b?.ringkasan ? <p className="leading-relaxed text-tx">{b.ringkasan}</p> : (
                <ul className="flex flex-col gap-1.5 text-sm text-tx2">
                  {w?.articles.slice(0, 4).map((a) => <li key={a.title}>{a.title} <span className="text-tx3">({a.source})</span></li>)}
                </ul>
              )}
            </Panel>

            <Panel n={1} label="Statistik liputan" loading={!w}>
              {w && (
                <>
                  <div className="flex gap-6">
                    <Big value={w.stats.total} label="artikel minggu ini" />
                    <Big value={w.stats.papers} label="akhbar" />
                  </div>
                  <p className="mt-3 font-mono text-[10px] uppercase tracking-widest text-tx3">Ikut akhbar</p>
                  <ul className="mt-1 flex flex-col gap-1">
                    {w.stats.bySource.map((s, i) => (
                      <li key={s.name} className="grid grid-cols-[7rem_1fr_1.5rem] items-center gap-2 text-xs">
                        <span className="truncate text-tx2">{s.name}</span>
                        <span className="h-2 overflow-hidden rounded-full bg-white/5">
                          <span className="bar block h-full rounded-full bg-holo/70" style={{ width: `${(s.count / maxSource) * 100}%`, animationDelay: `${300 + i * 80}ms` }} />
                        </span>
                        <span className="text-right font-mono tabular-nums text-tx3">{s.count}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 font-mono text-[10px] uppercase tracking-widest text-tx3">7 hari</p>
                  <div className="mt-1 flex h-16 items-end gap-1.5" aria-label="Bilangan artikel setiap hari">
                    {w.stats.days.map((d) => (
                      <div key={d.daysAgo} className="flex flex-1 flex-col items-center gap-1">
                        <span className="grow-y w-full rounded-t bg-gold/70" style={{ height: `${Math.max(4, (d.count / maxDay) * 48)}px` }} title={`${d.count} artikel`} />
                        <span className="font-mono text-[9px] text-tx3">{dayName(d.daysAgo)}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </Panel>

            <Panel n={2} label="Reaksi dan kenyataan" loading={!w}>
              {b?.kenyataan.length ? (
                <ul className="flex flex-col gap-2.5">
                  {b.kenyataan.map((k) => (
                    <li key={k.siapa + k.kata} className="border-l-2 border-gold/60 pl-3 text-sm">
                      <p className="font-semibold text-gold2">{k.siapa}</p>
                      <p className="text-tx2">{k.kata}</p>
                    </li>
                  ))}
                </ul>
              ) : <Empty>Tiada kenyataan dalam tajuk berita setakat ini.</Empty>}
              <p className="mt-3 font-mono text-[10px] text-tx3">Dari kenyataan yang dilaporkan akhbar</p>
            </Panel>

            <Panel n={3} label="Angka dalam berita" loading={!w}>
              {b?.angka.length ? (
                <ul className="grid grid-cols-2 gap-3">
                  {b.angka.map((a) => (
                    <li key={a.nilai + a.maksud}>
                      <p className="font-mono text-2xl font-semibold tabular-nums text-holo">{a.nilai}</p>
                      <p className="text-xs leading-snug text-tx2">{a.maksud}</p>
                    </li>
                  ))}
                </ul>
              ) : <Empty>Tiada angka disebut dalam tajuk berita.</Empty>}
            </Panel>

            <Panel n={4} label="Topik berkaitan" loading={!w}>
              {b?.berkaitan.length ? (
                <div className="flex flex-wrap gap-2">
                  {b.berkaitan.map((t) => (
                    <button key={t} onClick={() => setTrail((x) => [...x, t])} className="rounded-full border border-holo/40 px-3 py-1.5 text-sm text-tx hover:bg-holo/10">
                      {t} →
                    </button>
                  ))}
                </div>
              ) : <Empty>Tiada topik berkaitan.</Empty>}
              <p className="mt-3 font-mono text-[10px] text-tx3">Tekan untuk buka paparan topik itu</p>
            </Panel>

            <Panel n={5} label="Baca dan tonton" loading={!w}>
              <ul className="flex flex-col gap-2 text-sm">
                {w?.articles.filter((a) => a.link).slice(0, 4).map((a) => (
                  <li key={a.link}>
                    <a href={a.link} target="_blank" rel="noreferrer" className="group block">
                      <span className="text-tx group-hover:text-holo">{a.title}</span>
                      <span className="block font-mono text-[10px] text-tx3">{a.source}{a.at ? ` · ${ago(a.at)}` : ""} ↗</span>
                    </a>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap gap-2">
                {(b?.tonton.length ? b.tonton : w ? [w.query] : []).map((q) => (
                  <a key={q} href={youtube(q)} target="_blank" rel="noreferrer" className="rounded-full border border-bad/40 px-3 py-1 text-xs text-tx2 hover:text-tx">
                    ▶ {q}
                  </a>
                ))}
              </div>
            </Panel>
          </div>
        )}
      </div>
    </div>
  );
}

export function Panel({ n, label, className = "", loading, children }: { n: number; label: string; className?: string; loading: boolean; children: ReactNode }) {
  return (
    <section className={`panel-in relative overflow-hidden rounded-2xl border border-holo/25 bg-holo/[0.04] p-4 ${className}`} style={{ animationDelay: `${n * 110}ms` }}>
      <p className="mb-2 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.25em] text-holo">
        <span>{label}</span><span className="text-tx3">0{n + 1}</span>
      </p>
      {loading ? (
        <div className="flex flex-col gap-2" aria-label="Memuatkan">
          <span className="h-3 w-11/12 animate-pulse rounded bg-white/8" />
          <span className="h-3 w-9/12 animate-pulse rounded bg-white/8" />
          <span className="h-3 w-10/12 animate-pulse rounded bg-white/8" />
        </div>
      ) : children}
    </section>
  );
}

export const Big = ({ value, label }: { value: number; label: string }) => (
  <div>
    <p className="font-mono text-3xl font-semibold tabular-nums text-tx">{value}</p>
    <p className="text-xs text-tx3">{label}</p>
  </div>
);

export const Empty = ({ children }: { children: ReactNode }) => <p className="text-sm text-tx3">{children}</p>;
