"use client";

import { useRef, useState } from "react";
import { useFamily } from "@/components/FamilyProvider";
import { Card, Empty, Pill, Screen, Toast, nameOf, useBoard, type Board } from "@/components/ui";

type Chore = Board["chores"][number];

export default function TugasanPage() {
  const { speaker, api, reloadMembers } = useFamily();
  const { board, error, flash, setFlash, setError, load, run } = useBoard();
  const [mineOnly, setMineOnly] = useState(true);
  const [uploading, setUploading] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const target = useRef<Chore | null>(null);

  const parent = speaker?.role === "admin";
  const chores = (board?.chores ?? []).filter((c) => !mineOnly || c.assignee_id === speaker?.id || c.assignee_id === null);
  const todo = chores.filter((c) => c.status === "todo");
  const done = chores.filter((c) => c.status === "done");
  const ranked = [...(board?.members ?? [])].sort((a, b) => b.points - a.points);
  const top = ranked[0]?.points || 1;

  function finish(c: Chore) {
    if (c.needs_photo) {
      target.current = c;
      fileRef.current?.click();
      return;
    }
    run("complete_chore", { title: c.title }, (o) => `Bagus ${o.siapa}! +${o.mata_dapat} mata.`);
  }

  async function sendPhoto(file: File | undefined) {
    const c = target.current;
    if (!file || !c || !speaker) return;
    setUploading(c.id);
    const form = new FormData();
    form.append("memberId", speaker.id);
    form.append("choreId", c.id);
    form.append("photo", await shrink(file), "bukti.jpg");
    const r = await api<Record<string, unknown>>("/api/chores/photo", { method: "POST", body: form });
    setUploading(null);
    if (fileRef.current) fileRef.current.value = "";
    if (r.ok) setFlash(`${r.data.reason} +${r.data.mata_dapat} mata untuk ${r.data.siapa}.`);
    else if (r.status !== 401) setError(String(r.data.reason ?? r.data.error ?? "Gambar tidak diterima."));
    await Promise.all([load(), reloadMembers()]);
  }

  return (
    <Screen title="Tugasan" sub="Siapkan tugasan, kumpul mata">
      <Card title="Kedudukan">
        {!board && <Empty>Memuat...</Empty>}
        <ol className="flex flex-col gap-2">
          {ranked.map((m, i) => (
            <li key={m.id} className="flex items-center gap-3">
              <span className="w-4 font-mono text-xs text-tx3">{i + 1}</span>
              <span className="w-16 shrink-0 truncate text-sm font-semibold" style={{ color: m.avatar_color }}>{m.name}</span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-white/5">
                <span className="block h-full rounded-full" style={{ width: `${(m.points / top) * 100}%`, background: m.avatar_color }} />
              </span>
              <span className="w-10 text-right font-mono text-sm">{m.points}</span>
            </li>
          ))}
        </ol>
      </Card>

      <div className="mt-4 flex items-center gap-2" role="group" aria-label="Tapis tugasan">
        {[true, false].map((v) => (
          <button key={String(v)} onClick={() => setMineOnly(v)} aria-pressed={mineOnly === v}
            className={`min-h-11 rounded-full border px-4 text-sm font-semibold ${mineOnly === v ? "border-gold text-gold" : "border-edge text-tx2"}`}>
            {v ? `Tugasan ${speaker?.name ?? "saya"}` : "Semua"}
          </button>
        ))}
      </div>

      <Card title={board ? `Belum siap (${todo.length})` : "Belum siap"} className="mt-3">
        {!board ? <Empty>Memuat...</Empty> : todo.length === 0 ? <Empty>Semua siap. Hebat!</Empty> : (
          <ul className="divide-y divide-edge">
            {todo.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 py-2.5">
                <span className="min-w-0">
                  <span className="font-semibold">{c.title}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-tx3">
                    {nameOf(board, c.assignee_id)} · <span className="font-mono">{c.points} mata</span>
                    {c.repeat !== "none" && <Pill>{c.repeat === "daily" ? "harian" : "mingguan"}</Pill>}
                    {c.needs_photo && <Pill tone="holo">perlu gambar</Pill>}
                  </span>
                </span>
                <button
                  onClick={() => finish(c)}
                  disabled={uploading === c.id}
                  className="min-h-11 shrink-0 rounded-full bg-gold px-4 text-sm font-bold text-[#1a0a12] disabled:opacity-50"
                >
                  {uploading === c.id ? "Menyemak..." : c.needs_photo ? "Hantar gambar" : "Siap"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {done.length > 0 && (
        <Card title={`Siap (${done.length})`} className="mt-3">
          <ul className="flex flex-col gap-1.5 text-sm">
            {done.map((c) => (
              <li key={c.id} className="flex flex-col">
                <span className="text-tx2"><span className="text-ok">✓</span> {c.title} · {nameOf(board, c.assignee_id)}</span>
                {c.photo_note && <span className="pl-4 text-xs text-tx3">{c.photo_note}</span>}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {parent && board && <AddChore board={board} onAdd={(args) => run("add_chore", args, (o) => `"${o.tugas}" untuk ${o.untuk}.`)} />}

      <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden"
        onChange={(e) => sendPhoto(e.target.files?.[0])} />
      <Toast flash={flash} error={error} />
    </Screen>
  );
}

function AddChore({ board, onAdd }: { board: Board; onAdd: (args: Record<string, unknown>) => void }) {
  const [title, setTitle] = useState("");
  const [member, setMember] = useState("");
  const [points, setPoints] = useState(10);
  const field = "rounded-full border border-edge bg-white/5 px-4 py-2 outline-none focus:border-gold";
  return (
    <Card title="Tambah tugasan" className="mt-3">
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          onAdd({ title: title.trim(), member: member || undefined, points });
          setTitle("");
        }}
      >
        <label htmlFor="ct" className="sr-only">Nama tugasan</label>
        <input id="ct" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Contoh: Basuh pinggan" maxLength={80} className={`${field} min-w-0 flex-[2_1_12rem]`} />
        <label htmlFor="cm" className="sr-only">Untuk siapa</label>
        <select id="cm" value={member} onChange={(e) => setMember(e.target.value)} className={`${field} flex-1`}>
          <option value="">Sesiapa</option>
          {board.members.map((m) => <option key={m.id} value={m.name}>{m.name}</option>)}
        </select>
        <label htmlFor="cp" className="sr-only">Mata</label>
        <input id="cp" type="number" min={1} max={100} value={points} onChange={(e) => setPoints(Number(e.target.value))} className={`${field} w-20`} />
        <button className="min-h-11 rounded-full bg-gold px-5 text-sm font-bold text-[#1a0a12]">Tambah</button>
      </form>
    </Card>
  );
}

/** Phone photos are big: resize to max 1280px JPEG before upload. */
async function shrink(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    return await new Promise((res) => canvas.toBlob((b) => res(b ?? file), "image/jpeg", 0.82));
  } catch {
    return file;
  }
}
