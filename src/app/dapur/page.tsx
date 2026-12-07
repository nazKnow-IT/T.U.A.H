"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useFamily } from "@/components/FamilyProvider";
import { Card, Empty, Pill, Screen, Toast, nameOf, useBoard } from "@/components/ui";
import { shrink } from "@/lib/client/image";
import { CREATORS, hasIngredient, suggest, videoUrl } from "@/lib/recipes";

const PLACES: Record<string, string> = { peti_sejuk: "Peti sejuk", freezer: "Freezer", almari: "Almari" };

export default function DapurPage() {
  const { board, error, flash, setError, run } = useBoard();
  const [item, setItem] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [allRecipes, setAllRecipes] = useState(false);
  const [want, setWant] = useState<string[]>([]); // "saya nak guna" ingredients
  const [spent, setSpent] = useState(0); // bumps the spending card after a receipt is saved

  const inStock = useMemo(() => (board?.pantry ?? []).filter((p) => p.qty > 0).map((p) => p.name), [board?.pantry]);
  // Recipes ranked by what is in the kitchen; picking ingredients keeps only dishes that use them all.
  const matching = useMemo(
    () => suggest(inStock).filter((r) => want.every((w) => r.ingredients.some((i) => hasIngredient([w], i)))),
    [inStock, want],
  );
  const recipes = allRecipes ? matching : matching.slice(0, 5);
  const low = board?.pantry.filter((p) => p.qty <= p.low_at || (p.expires_in !== null && p.expires_in <= 2)) ?? [];
  const toBuy = low.filter((p) => !board?.shopping.some((s) => s.item.toLowerCase() === p.name.toLowerCase()));

  return (
    <Screen title="Dapur" sub="Stok, senarai beli-belah dan resipi">
      <Card title={board ? `Senarai beli-belah (${board.shopping.length})` : "Senarai beli-belah"}>
        {board && board.shopping.length === 0 && <Empty>Senarai kosong.</Empty>}
        <ul className="divide-y divide-edge">
          {board?.shopping.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 py-1.5">
              <span>{s.item}<span className="ml-2 text-xs text-tx3">{nameOf(board, s.added_by)}</span></span>
              <button onClick={() => run("mark_bought", { items: [s.item] }, () => `${s.item} dibeli.`)}
                className="min-h-11 rounded-full border border-edge px-4 text-xs font-semibold text-tx2 hover:text-ok">
                Dah beli
              </button>
            </li>
          ))}
        </ul>
        <form className="mt-2 flex gap-2" onSubmit={(e) => {
          e.preventDefault();
          const items = item.split(",").map((x) => x.trim()).filter(Boolean);
          if (!items.length) return;
          run("add_to_shopping_list", { items }, (o) => (o.ditambah as string[]).length ? "Ditambah ke senarai." : "Sudah ada dalam senarai.");
          setItem("");
        }}>
          <label htmlFor="si" className="sr-only">Barang</label>
          <input id="si" value={item} onChange={(e) => setItem(e.target.value)} placeholder="Gula, tepung..." maxLength={120}
            className="min-w-0 flex-1 rounded-full border border-edge bg-white/5 px-4 py-2 outline-none focus:border-gold" />
          <button className="min-h-11 rounded-full bg-gold px-4 text-sm font-bold text-[#1a0a12]">Tambah</button>
        </form>
        {toBuy.length > 0 && (
          <button onClick={() => run("add_to_shopping_list", { items: toBuy.map((p) => p.name) }, () => "Barang hampir habis ditambah.")}
            className="mt-3 text-sm font-semibold text-holo">
            + Tambah yang hampir habis: {toBuy.map((p) => p.name).join(", ")}
          </button>
        )}
      </Card>

      <ReceiptScan
        onError={setError}
        onSave={async (items, bought, purchase) => {
          const r = await run("restock", { items, bought, purchase }, (o) =>
            `Stok dikemas kini: ${(o.stok as string[]).length} barang${(o.dibeli as string[]).length ? `, ${(o.dibeli as string[]).length} keluar dari senarai` : ""}${o.belanja ? `, ${o.belanja} direkod` : ""}.`);
          if (r?.ok) setSpent((n) => n + 1);
          return Boolean(r?.ok);
        }}
      />

      <Spending version={spent} />

      <Card title="Stok dapur" className="mt-3">
        {!board ? <Empty>Memuat...</Empty> : Object.entries(PLACES).map(([key, label]) => {
          const rows = board.pantry.filter((p) => p.location === key);
          if (!rows.length) return null;
          return (
            <div key={key} className="mb-3 last:mb-0">
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-tx3">{label}</h3>
              <ul className="divide-y divide-edge">
                {rows.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2 py-1.5">
                    <span className="min-w-0">
                      {p.name}
                      <span className="ml-2 inline-flex gap-1">
                        {p.qty <= p.low_at && <Pill tone="warn">rendah</Pill>}
                        {p.expires_in !== null && p.expires_in <= 2 && <Pill tone={p.expires_in < 0 ? "bad" : "warn"}>{p.expires_in < 0 ? "luput" : `luput ${p.expires_in}h`}</Pill>}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1">
                      <QtyBtn label={`Kurang ${p.name}`} onClick={() => run("set_pantry_qty", { item: p.name, qty: Math.max(0, p.qty - 1) })}>−</QtyBtn>
                      <span className="w-16 text-center font-mono text-sm">{p.qty} {p.unit}</span>
                      <QtyBtn label={`Tambah ${p.name}`} onClick={() => run("set_pantry_qty", { item: p.name, qty: p.qty + 1 })}>+</QtyBtn>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </Card>

      <Card title="Nak masak apa?" className="mt-3">
        <p className="-mt-1 mb-2 text-xs text-tx3">Ikut bahan yang ada di dapur. Tekan bahan yang nak digunakan.</p>
        {!board && <Empty>Memuat...</Empty>}
        {board && inStock.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Bahan yang ada">
            {inStock.map((name) => {
              const on = want.includes(name);
              return (
                <button key={name} aria-pressed={on}
                  onClick={() => setWant((w) => (on ? w.filter((x) => x !== name) : [...w, name]))}
                  className={`min-h-9 rounded-full border px-3 text-xs font-semibold transition-colors ${on ? "border-gold bg-gold/15 text-gold" : "border-edge text-tx2 hover:text-tx"}`}>
                  {on ? "✓ " : ""}{name}
                </button>
              );
            })}
          </div>
        )}
        {board && matching.length === 0 && <Empty>Tiada resipi guna semua bahan itu. Buang satu pilihan.</Empty>}
        <ul className="flex flex-col gap-2">
          {board && recipes.map((r) => (
            <li key={r.name} className="rounded-xl border border-edge">
              <button onClick={() => setOpen(open === r.name ? null : r.name)} aria-expanded={open === r.name}
                className="flex min-h-11 w-full items-center justify-between gap-2 px-3 py-2 text-left">
                <span className="min-w-0">
                  <span className="block font-semibold">{r.name}</span>
                  <span className="block truncate text-xs text-tx3">
                    {r.tiada.length === 0 ? "Semua bahan ada" : `Kurang: ${r.tiada.join(", ")}`}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2 text-xs">
                  <span className="font-mono text-tx3">{r.minutes} min</span>
                  <Pill tone={r.tiada.length === 0 ? "ok" : r.tiada.length === 1 ? "holo" : "muted"}>
                    {r.tiada.length === 0 ? "Boleh masak!" : `${r.ada.length}/${r.ingredients.length} bahan`}
                  </Pill>
                </span>
              </button>
              {open === r.name && (
                <div className="border-t border-edge px-3 py-2 text-sm">
                  <p className="mb-2 flex flex-wrap gap-x-3 gap-y-1">
                    {r.ingredients.map((i) => (
                      <span key={i} className={r.ada.includes(i) ? "text-ok" : "text-tx3 line-through decoration-bad/60"}>
                        {r.ada.includes(i) ? "✓" : "✗"} {i}
                      </span>
                    ))}
                  </p>
                  {r.tiada.length > 0 && (
                    <p className="mb-2 text-tx2">
                      Perlu beli: {r.tiada.join(", ")}{" "}
                      <button onClick={() => run("add_to_shopping_list", { items: r.tiada }, () => "Bahan ditambah ke senarai.")}
                        className="font-semibold text-holo">+ senarai</button>
                    </p>
                  )}
                  <ol className="list-decimal pl-5 text-tx2">{r.steps.map((s) => <li key={s}>{s}</li>)}</ol>
                  <p className="mt-2 text-xs text-tx3">Tonton cara masak di YouTube:</p>
                  <div className="flex flex-wrap gap-x-4">
                    {[undefined, ...CREATORS].map((c) => (
                      <a key={c ?? "all"} href={videoUrl(r.name, c)} target="_blank" rel="noopener noreferrer"
                        className="inline-block min-h-11 py-3 font-semibold text-holo">{c ?? "Semua video"} ↗</a>
                    ))}
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
        {board && (
          <button onClick={() => setAllRecipes(!allRecipes)} className="mt-2 min-h-11 text-sm font-semibold text-gold">
            {allRecipes ? "Tunjuk 5 sahaja" : `Lihat semua (${matching.length})`}
          </button>
        )}
      </Card>
      <Toast flash={flash} error={error} />
    </Screen>
  );
}

function QtyBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-label={label}
      className="grid size-9 place-items-center rounded-full border border-edge text-lg text-tx2 hover:border-gold hover:text-gold">
      {children}
    </button>
  );
}

type ScanItem = {
  line: string; name: string; qty: number;
  pantry: { id: string; name: string; qty: number; unit: string } | null;
  shopping: { id: string; item: string } | null;
};

/**
 * Receipt scan: photo of a grocery receipt, ILMU Vision reads it, the family ticks what to keep,
 * then the pantry goes up and bought items leave the shopping list.
 */
function ReceiptScan({ onSave, onError }: {
  onSave: (
    items: { pantry_id?: string; name: string; add: number }[], bought: string[],
    purchase: { shop: string; total: number; date: string },
  ) => Promise<boolean>;
  onError: (msg: string) => void;
}) {
  const { speaker, api } = useFamily();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [shop, setShop] = useState("");
  const [total, setTotal] = useState("");
  const [date, setDate] = useState("");
  const [items, setItems] = useState<(ScanItem & { keep: boolean })[] | null>(null);

  async function scan(file: File | undefined) {
    if (!file || !speaker) return;
    setBusy(true);
    onError("");
    const form = new FormData();
    form.append("memberId", speaker.id);
    form.append("photo", await shrink(file, 1600, 0.85), "resit.jpg");
    const r = await api<{ shop?: string; total?: number; date?: string; items?: ScanItem[]; error?: string }>("/api/dapur/receipt", { method: "POST", body: form });
    setBusy(false);
    if (fileRef.current) fileRef.current.value = "";
    if (r.ok && r.data.items) {
      setShop(r.data.shop ?? "");
      setTotal(r.data.total ? r.data.total.toFixed(2) : "");
      setDate(r.data.date ?? "");
      setItems(r.data.items.map((i) => ({ ...i, keep: true })));
    } else if (r.status !== 401) onError(r.data.error ?? "Imbasan resit gagal.");
  }

  async function save() {
    if (!items) return;
    const kept = items.filter((i) => i.keep);
    setBusy(true);
    const ok = await onSave(
      kept.map((i) => ({ pantry_id: i.pantry?.id, name: i.name, add: i.qty })),
      kept.flatMap((i) => (i.shopping ? [i.shopping.id] : [])),
      { shop, total: Number(total) || 0, date },
    );
    setBusy(false);
    if (ok) setItems(null);
  }

  return (
    <Card
      title="Imbas resit"
      className="mt-3"
      action={!items && (
        <button onClick={() => fileRef.current?.click()} disabled={busy || !speaker}
          className="min-h-11 rounded-full bg-gold px-4 text-sm font-bold text-[#1a0a12] disabled:opacity-50">
          {busy ? "Membaca resit..." : "Imbas resit"}
        </button>
      )}
    >
      {!items && <p className="text-sm text-tx3">Ambil gambar resit kedai. ILMU baca barang, stok dapur naik, senarai beli-belah dikemas kini.</p>}
      {items && (
        <>
          <div className="mb-2 flex items-center justify-between gap-3">
            <p className="min-w-0 truncate text-sm text-tx2">{shop || "Kedai"}</p>
            <label className="flex shrink-0 items-center gap-1 font-mono text-sm">
              <span className="text-tx3">Jumlah RM</span>
              <input
                type="number" inputMode="decimal" min={0} step="0.01" value={total} onChange={(e) => setTotal(e.target.value)}
                className="w-20 rounded-full border border-edge bg-white/5 px-2 py-1 text-center outline-none focus:border-gold"
              />
            </label>
          </div>
          <ul className="divide-y divide-edge">
            {items.map((it, i) => (
              <li key={i} className="flex items-center gap-3 py-2">
                <input
                  id={`rc-${i}`} type="checkbox" checked={it.keep} className="size-5 accent-[var(--gold)]"
                  onChange={(e) => setItems((xs) => xs && xs.map((x, j) => (j === i ? { ...x, keep: e.target.checked } : x)))}
                />
                <label htmlFor={`rc-${i}`} className="min-w-0 flex-1">
                  <span className="font-semibold">{it.name}</span>
                  <span className="block truncate text-xs text-tx3">
                    {it.line}{it.pantry ? "" : " · barang baru"}{it.shopping ? " · dalam senarai beli" : ""}
                  </span>
                </label>
                <span className="flex shrink-0 items-center gap-1 font-mono text-sm text-ok">
                  +
                  <input
                    type="number" min={1} max={99} value={it.qty} aria-label={`Kuantiti ${it.name}`}
                    onChange={(e) => setItems((xs) => xs && xs.map((x, j) => (j === i ? { ...x, qty: Math.max(1, Math.min(99, Number(e.target.value) || 1)) } : x)))}
                    className="w-14 rounded-full border border-edge bg-white/5 px-2 py-1 text-center outline-none focus:border-gold"
                  />
                  <span className="w-9 truncate text-xs text-tx3">{it.pantry?.unit ?? "unit"}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex gap-2">
            <button onClick={() => setItems(null)} className="glass min-h-11 flex-1 rounded-full px-4 text-sm font-semibold text-tx2">Batal</button>
            <button onClick={save} disabled={busy || !items.some((i) => i.keep)}
              className="min-h-11 flex-1 rounded-full bg-gold px-4 text-sm font-bold text-[#1a0a12] disabled:opacity-50">
              {busy ? "Menyimpan..." : "Kemas kini stok"}
            </button>
          </div>
        </>
      )}
      <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden"
        onChange={(e) => scan(e.target.files?.[0])} />
    </Card>
  );
}

type SpendingData = {
  bulan: string; jumlah: string; bilangan_resit: number; bulan_lepas: string;
  ikut_kedai: { kedai: string; jumlah: string; resit: number }[];
  terkini: { kedai: string; tarikh: string; jumlah: string }[];
  nilai: { total: number; last: number };
};

/** Belanja bulanan: totals from scanned receipts, by shop, against last month. */
function Spending({ version }: { version: number }) {
  const { speaker, api } = useFamily();
  const [data, setData] = useState<SpendingData | null>(null);

  useEffect(() => {
    if (!speaker) return;
    let alive = true;
    api<SpendingData>("/api/tool", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberId: speaker.id, tool: "get_spending", args: {} }),
    }).then((r) => { if (alive && r.ok) setData(r.data); });
    return () => { alive = false; };
  }, [speaker, api, version]);

  const { total = 0, last = 0 } = data?.nilai ?? {};
  const diff = last > 0 ? Math.round(((total - last) / last) * 100) : null;
  const top = data?.ikut_kedai[0];

  return (
    <Card title="Belanja bulan ini" className="mt-3" action={data && <span className="text-xs text-tx3">{data.bulan}</span>}>
      {!data ? <Empty>Memuat...</Empty> : data.bilangan_resit === 0 ? (
        <p className="text-sm text-tx3">Belum ada resit bulan ini. Imbas resit kedai dan jumlahnya direkod di sini.</p>
      ) : (
        <>
          <div className="flex items-end justify-between gap-3">
            <p className="font-display text-3xl font-extrabold text-gold">{data.jumlah}</p>
            <p className="text-right text-xs text-tx3">
              {data.bilangan_resit} resit
              {diff !== null && (
                <span className={`block font-semibold ${diff > 0 ? "text-warn" : "text-ok"}`}>
                  {diff > 0 ? "▲" : "▼"} {Math.abs(diff)}% berbanding bulan lepas
                </span>
              )}
            </p>
          </div>
          {top && total > 0 && (
            <ul className="mt-3 flex flex-col gap-2">
              {data.ikut_kedai.slice(0, 4).map((s) => {
                const v = Number(s.jumlah.replace(/[^\d.]/g, ""));
                return (
                  <li key={s.kedai} className="text-sm">
                    <div className="flex justify-between gap-2"><span className="truncate">{s.kedai}</span><span className="font-mono text-tx2">{s.jumlah}</span></div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/5">
                      <div className="h-full rounded-full bg-gradient-to-r from-holo to-gold" style={{ width: `${Math.max(4, (v / total) * 100)}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-3 text-xs text-tx3">Tanya Tuah: &quot;Berapa belanja dapur bulan ni?&quot;</p>
        </>
      )}
    </Card>
  );
}
