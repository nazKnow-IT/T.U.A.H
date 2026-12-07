"use client";

import { useEffect, useState } from "react";
import { useFamily } from "./FamilyProvider";
import { Big, Empty, Panel } from "./NewsWall";
import { CREATORS, videoUrl } from "@/lib/recipes";

export type WallRequest = { kind: "recipe" | "knowledge"; q: string };

type RecipeWall = {
  kind: "recipe"; title: string; fromTuah: boolean; minutes: number | null;
  ingredients: { name: string; have: boolean }[]; steps: string[]; about: string; tips: string[];
  image: string | null; wikiUrl: string | null; related: { name: string; pct: number }[];
};
type KnowledgeWall = {
  kind: "knowledge"; title: string;
  wiki: { extract: string; image: string | null; url: string; lang: "ms" | "en" } | null;
  brief: {
    ringkasan: string; fakta: string[]; angka: { nilai: string; maksud: string }[];
    amaran: string; berkaitan: string[]; tonton: string[];
  } | null;
};
type Data = (RecipeWall | KnowledgeWall) & { error?: string };

const youtube = (q: string) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;

/**
 * JARVIS wall for a recipe or a general question, in the same style as the news wall.
 * Recipe: what is in the family's kitchen, steps, tips, videos, similar dishes.
 * Knowledge: ILMU's explanation, the Wikipedia summary, key facts, numbers, safety, related topics.
 */
export function InfoWall({ request, onClose }: { request: WallRequest; onClose: () => void }) {
  const { speaker, api } = useFamily();
  const [trail, setTrail] = useState<WallRequest[]>([request]);
  const cur = trail[trail.length - 1];
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState("");
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [added, setAdded] = useState("");
  const speakerId = speaker?.id;
  const key = `${speakerId}:${cur.kind}:${cur.q}`;
  const loading = loadedKey !== key;

  useEffect(() => {
    if (!speakerId) return;
    let cancelled = false;
    const q = new URLSearchParams({ memberId: speakerId, q: cur.q, ...(cur.kind === "recipe" ? { kind: "recipe" } : {}) });
    api<Data>(`/api/wall?${q}`, { cache: "no-store" })
      .then(({ ok, data }) => {
        if (cancelled) return;
        if (ok) { setData(data); setFailed(""); setAdded(""); } else setFailed(data.error || "Tak dapat buka paparan.");
      })
      .catch(() => { if (!cancelled) setFailed("Tak dapat buka paparan."); })
      .finally(() => { if (!cancelled) setLoadedKey(key); });
    return () => { cancelled = true; };
  }, [api, key, speakerId, cur.kind, cur.q]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  const d = loading ? null : data;
  const open = (next: WallRequest) => setTrail((t) => [...t, next]);
  const isRecipe = cur.kind === "recipe" || d?.kind === "recipe";

  async function addMissing(items: string[]) {
    if (!speakerId || !items.length) return;
    const { ok } = await api("/api/tool", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberId: speakerId, tool: "add_to_shopping_list", args: { items } }),
    });
    setAdded(ok ? "Ditambah ke senarai beli-belah." : "Tak dapat tambah ke senarai.");
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-g0/95 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={isRecipe ? "Paparan resipi" : "Paparan maklumat"}>
      <header className="flex items-start gap-3 border-b border-holo/20 px-4 py-3 sm:px-6">
        {trail.length > 1 && (
          <button onClick={() => setTrail((t) => t.slice(0, -1))} className="mt-1 rounded-full border border-edge px-3 py-1 text-sm text-tx2 hover:text-tx" aria-label="Kembali">←</button>
        )}
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.25em] text-holo">
            <span className="size-1.5 animate-pulse rounded-full bg-holo" /> Tuah · {isRecipe ? "Resipi" : "Maklumat"}
          </p>
          <h2 className="mt-1 text-lg font-semibold leading-snug sm:text-xl">{d?.title ?? (failed && !loading ? "Tuah" : "Menganalisis…")}</h2>
          {d?.kind === "recipe" && (
            <p className="mt-0.5 font-mono text-xs text-tx3">{d.fromTuah ? "Resipi Tuah" : "Resipi cadangan ILMU"} · dapur keluarga diperiksa</p>
          )}
          {d?.kind === "knowledge" && (
            <p className="mt-0.5 font-mono text-xs text-tx3">{d.wiki ? `Wikipedia (${d.wiki.lang === "ms" ? "Melayu" : "English"}) + ILMU` : "Pengetahuan ILMU"}</p>
          )}
        </div>
        <button onClick={onClose} className="rounded-full border border-edge px-3 py-1 text-sm text-tx2 hover:text-tx" aria-label="Tutup paparan">✕</button>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
        {failed && !loading ? (
          <p className="rounded-xl border border-bad/40 px-4 py-3 text-sm text-bad">{failed}</p>
        ) : isRecipe ? (
          <RecipePanels d={d?.kind === "recipe" ? d : null} open={open} addMissing={addMissing} added={added} />
        ) : (
          <KnowledgePanels d={d?.kind === "knowledge" ? d : null} open={open} />
        )}
      </div>
    </div>
  );
}

function Picture({ src, alt }: { src: string | null | undefined; alt: string }) {
  if (!src) return null;
  // eslint-disable-next-line @next/next/no-img-element -- a Wikipedia thumbnail
  return <img src={src} alt={alt} className="mb-3 max-h-48 w-full rounded-xl object-cover sm:float-left sm:mb-1 sm:mr-4 sm:w-48" />;
}

function RecipePanels({ d, open, addMissing, added }: {
  d: RecipeWall | null; open: (r: WallRequest) => void; addMissing: (items: string[]) => void; added: string;
}) {
  const have = d?.ingredients.filter((i) => i.have).length ?? 0;
  const total = d?.ingredients.length ?? 0;
  const missing = d?.ingredients.filter((i) => !i.have).map((i) => i.name) ?? [];
  const pct = total ? Math.round((have / total) * 100) : 0;
  return (
    <div className="mx-auto grid max-w-6xl gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <Panel n={0} label="Tentang masakan" className="sm:col-span-2" loading={!d}>
        <Picture src={d?.image} alt={d?.title ?? ""} />
        <p className="leading-relaxed text-tx">{d?.about || "Masakan rumah Malaysia."}</p>
        {d?.wikiUrl && <a href={d.wikiUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block font-mono text-[10px] text-tx3 hover:text-holo">Wikipedia ↗</a>}
      </Panel>

      <Panel n={1} label="Statistik dapur" loading={!d}>
        <div className="flex gap-6">
          <Big value={have} label={`daripada ${total} bahan ada`} />
          {d?.minutes ? <Big value={d.minutes} label="minit" /> : null}
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/5" aria-label={`${pct}% bahan ada`}>
          <span className="bar block h-full rounded-full bg-holo/70" style={{ width: `${pct}%` }} />
        </div>
        <p className={`mt-2 text-sm font-semibold ${missing.length ? "text-warn" : "text-ok"}`}>
          {missing.length ? `Kurang ${missing.length} bahan` : "Boleh masak sekarang!"}
        </p>
      </Panel>

      <Panel n={2} label="Bahan" loading={!d}>
        <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
          {d?.ingredients.map((i) => (
            <li key={i.name} className={i.have ? "text-tx" : "text-tx3"}>
              <span className={i.have ? "text-ok" : "text-bad"}>{i.have ? "✓" : "✗"}</span> {i.name}
            </li>
          ))}
        </ul>
        {missing.length > 0 && (
          <button onClick={() => addMissing(missing)} className="mt-3 rounded-full border border-holo/40 px-3 py-1.5 text-xs text-holo hover:bg-holo/10">
            + Tambah yang kurang ke senarai
          </button>
        )}
        {added && <p className="mt-2 text-xs text-ok">{added}</p>}
      </Panel>

      <Panel n={3} label="Langkah" className="sm:col-span-2" loading={!d}>
        {d?.steps.length ? (
          <ol className="flex flex-col gap-2">
            {d.steps.map((s, i) => (
              <li key={i} className="flex gap-3 text-sm leading-relaxed">
                <span className="font-mono text-holo">{String(i + 1).padStart(2, "0")}</span><span className="text-tx">{s}</span>
              </li>
            ))}
          </ol>
        ) : <Empty>Tiada langkah. Tonton video di sebelah.</Empty>}
      </Panel>

      <Panel n={4} label="Tip dan tonton" loading={!d}>
        {d?.tips.length ? (
          <ul className="mb-3 flex flex-col gap-1.5 border-l-2 border-gold/60 pl-3 text-sm text-tx2">
            {d.tips.map((t) => <li key={t}>{t}</li>)}
          </ul>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {d && [undefined, ...CREATORS].map((c) => (
            <a key={c ?? "all"} href={videoUrl(d.title, c)} target="_blank" rel="noreferrer" className="rounded-full border border-bad/40 px-3 py-1 text-xs text-tx2 hover:text-tx">
              ▶ {c ?? "Semua video"}
            </a>
          ))}
        </div>
      </Panel>

      <Panel n={5} label="Resipi berkaitan" loading={!d}>
        {d?.related.length ? (
          <div className="flex flex-wrap gap-2">
            {d.related.map((r) => (
              <button key={r.name} onClick={() => open({ kind: "recipe", q: r.name })} className="rounded-full border border-holo/40 px-3 py-1.5 text-sm text-tx hover:bg-holo/10">
                {r.name} <span className="font-mono text-[10px] text-tx3">{r.pct}% ada</span> →
              </button>
            ))}
          </div>
        ) : <Empty>Tiada resipi serupa dalam koleksi Tuah.</Empty>}
      </Panel>
    </div>
  );
}

function KnowledgePanels({ d, open }: { d: KnowledgeWall | null; open: (r: WallRequest) => void }) {
  const b = d?.brief;
  return (
    <div className="mx-auto grid max-w-6xl gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <Panel n={0} label="Penerangan" className="sm:col-span-2" loading={!d}>
        <Picture src={d?.wiki?.image} alt={d?.title ?? ""} />
        <p className="leading-relaxed text-tx">{b?.ringkasan || d?.wiki?.extract || "Tiada penerangan."}</p>
      </Panel>

      <Panel n={1} label="Fakta utama" loading={!d}>
        {b?.fakta.length ? (
          <ol className="flex flex-col gap-2">
            {b.fakta.map((f, i) => (
              <li key={f} className="flex gap-3 text-sm leading-relaxed">
                <span className="font-mono text-holo">{String(i + 1).padStart(2, "0")}</span><span className="text-tx2">{f}</span>
              </li>
            ))}
          </ol>
        ) : <Empty>Tiada fakta tambahan.</Empty>}
      </Panel>

      <Panel n={2} label="Sumber: Wikipedia" loading={!d}>
        {d?.wiki ? (
          <>
            <p className="line-clamp-[8] text-sm leading-relaxed text-tx2">{d.wiki.extract}</p>
            <a href={d.wiki.url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm text-holo hover:underline">Baca di Wikipedia ↗</a>
          </>
        ) : <Empty>Tiada rencana Wikipedia dijumpai. Penerangan dari pengetahuan ILMU.</Empty>}
      </Panel>

      <Panel n={3} label={b?.amaran ? "Amaran keselamatan" : "Angka penting"} loading={!d}>
        {b?.amaran && (
          <p className="mb-3 rounded-xl border border-warn/40 bg-warn/10 px-3 py-2 text-sm text-warn">⚠ {b.amaran}</p>
        )}
        {b?.angka.length ? (
          <ul className="grid grid-cols-2 gap-3">
            {b.angka.map((a) => (
              <li key={a.nilai + a.maksud}>
                <p className="font-mono text-2xl font-semibold tabular-nums text-holo">{a.nilai}</p>
                <p className="text-xs leading-snug text-tx2">{a.maksud}</p>
              </li>
            ))}
          </ul>
        ) : !b?.amaran ? <Empty>Tiada angka penting.</Empty> : null}
      </Panel>

      <Panel n={4} label="Topik berkaitan" loading={!d}>
        {b?.berkaitan.length ? (
          <div className="flex flex-wrap gap-2">
            {b.berkaitan.map((t) => (
              <button key={t} onClick={() => open({ kind: "knowledge", q: t })} className="rounded-full border border-holo/40 px-3 py-1.5 text-sm text-tx hover:bg-holo/10">{t} →</button>
            ))}
          </div>
        ) : <Empty>Tiada topik berkaitan.</Empty>}
        <p className="mt-3 font-mono text-[10px] text-tx3">Tekan untuk buka paparan topik itu</p>
      </Panel>

      <Panel n={5} label="Tonton" loading={!d}>
        <div className="flex flex-wrap gap-2">
          {(b?.tonton.length ? b.tonton : d ? [d.title] : []).map((q) => (
            <a key={q} href={youtube(q)} target="_blank" rel="noreferrer" className="rounded-full border border-bad/40 px-3 py-1 text-xs text-tx2 hover:text-tx">▶ {q}</a>
          ))}
        </div>
      </Panel>
    </div>
  );
}
