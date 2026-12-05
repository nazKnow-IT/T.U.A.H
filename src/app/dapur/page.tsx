"use client";

import { useMemo, useState } from "react";
import { Card, Empty, Pill, Screen, Toast, nameOf, useBoard } from "@/components/ui";
import { suggest } from "@/lib/recipes";

const PLACES: Record<string, string> = { peti_sejuk: "Peti sejuk", freezer: "Freezer", almari: "Almari" };

export default function DapurPage() {
  const { board, error, flash, run } = useBoard();
  const [item, setItem] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const recipes = useMemo(
    () => suggest((board?.pantry ?? []).filter((p) => p.qty > 0).map((p) => p.name)).slice(0, 4),
    [board?.pantry],
  );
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
        <p className="-mt-1 mb-2 text-xs text-tx3">Ikut bahan yang ada di dapur.</p>
        {!board && <Empty>Memuat...</Empty>}
        <ul className="flex flex-col gap-2">
          {board && recipes.map((r) => (
            <li key={r.name} className="rounded-xl border border-edge">
              <button onClick={() => setOpen(open === r.name ? null : r.name)} aria-expanded={open === r.name}
                className="flex min-h-11 w-full items-center justify-between gap-2 px-3 py-2 text-left">
                <span className="font-semibold">{r.name}</span>
                <span className="flex items-center gap-2 text-xs">
                  <span className="font-mono text-tx3">{r.minutes} min</span>
                  <Pill tone={r.tiada.length === 0 ? "ok" : r.score >= 0.5 ? "holo" : "muted"}>{r.ada.length}/{r.ingredients.length} bahan</Pill>
                </span>
              </button>
              {open === r.name && (
                <div className="border-t border-edge px-3 py-2 text-sm">
                  {r.tiada.length > 0 && (
                    <p className="mb-2 text-tx2">
                      Perlu: {r.tiada.join(", ")}{" "}
                      <button onClick={() => run("add_to_shopping_list", { items: r.tiada }, () => "Bahan ditambah ke senarai.")}
                        className="font-semibold text-holo">+ senarai</button>
                    </p>
                  )}
                  <ol className="list-decimal pl-5 text-tx2">{r.steps.map((s) => <li key={s}>{s}</li>)}</ol>
                </div>
              )}
            </li>
          ))}
        </ul>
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
