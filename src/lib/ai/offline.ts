import "server-only";
import { findPlace } from "../places";
import { findMember, runTool, type ToolContext } from "./tools";

/**
 * Offline brain: understands common Malay commands with simple rules and calls the same tools
 * the ILMU brain uses. It keeps the app usable (and demo-able) before the ILMU key arrives.
 */

/** final: a sure answer the ILMU brain should not second-guess (e.g. unknown place). */
type Reply = { reply: string; tools: string[]; final?: boolean };
type Row = Record<string, unknown>;

const list = (xs: string[]) =>
  xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} dan ${xs[xs.length - 1]}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Text after a trigger word, cleaned of filler at the ends. */
function after(text: string, re: RegExp) {
  const m = text.match(re);
  if (!m) return "";
  return text.slice((m.index ?? 0) + m[0].length)
    .replace(/\b(dalam|ke) senarai.*$/i, "")
    .replace(/[?.!]+$/, "")
    .replace(/^\s*(saya|aku|tolong)\s+/i, "")
    .trim();
}

export async function offlineBrain(ctx: ToolContext, raw: string): Promise<Reply> {
  const text = raw.trim();
  const t = text.toLowerCase();
  const name = ctx.speaker.name;
  const call = async (tool: string, args: Row = {}) => ({ tool, out: await runTool(ctx, tool, args) });

  // Emergency first.
  if (/\b(kebakaran|terbakar|api marak|kemalangan|pengsan|sesak nafas|tolong!|kecemasan)\b/.test(t)) {
    return { reply: "Ini kecemasan. Hubungi 999 sekarang, dan beritahu orang dewasa berdekatan.", tools: [] };
  }

  // Announcements, by anyone: "umumkan kepada semua: kemas bilik", "beritahu Adik supaya basuh baju",
  // "pesan kat Kakak angkat kain".
  const notice = text.match(/^(?:tuah[, ]+)?(?:tolong\s+)?(umumkan|buat pengumuman|beritahu|bagitahu|bagitau|pesan|suruh)[\s:]+(?:(?:kepada|pada|kat|dekat)\s+)?(\S+?)(?:\s+orang)?\s*[:,-]?\s+(?:(?:supaya|untuk|yang|bahawa|agar)\s+)?(.+)$/i);
  if (notice) {
    const [, verb, who, rest] = notice;
    const all = /^(semua|keluarga|everyone|all)$/i.test(who);
    const member = all || /^(saya|aku|sy|me)$/i.test(who) ? null : findMember(ctx, who);
    const announce = /^(umumkan|buat pengumuman)$/i.test(verb);
    if (all || member || announce) {
      const body = (all || member ? rest : `${who} ${rest}`).replace(/[.!]+$/, "");
      const { tool, out } = await call("send_announcement", { text: cap(body), to: member?.name ?? "" });
      const o = out as { ok?: boolean; pengumuman?: string; kepada?: string[]; peribadi?: boolean; error?: string };
      if (!o.ok) return { reply: o.error ?? "Tak dapat hantar pesanan.", tools: [tool], final: true };
      return {
        reply: o.peribadi
          ? `Baik ${name}, pesanan untuk ${o.kepada?.[0]} dihantar: "${o.pengumuman}". Dia akan nampak dan dengar bila buka Tuah.`
          : `Baik ${name}, pengumuman dihantar kepada ${list(o.kepada ?? [])}: "${o.pengumuman}". Mereka akan nampak dan dengar bila buka Tuah.`,
        tools: [tool], final: true,
      };
    }
  }
  if (/\b(pengumuman|announcement)\b/.test(t)) {
    const { tool, out } = await call("get_announcements");
    const rows = out as { dari: string; pengumuman: string }[];
    if (!Array.isArray(rows) || !rows.length) return { reply: "Tiada pengumuman baru untuk awak.", tools: [tool] };
    return { reply: rows.map((r) => `Pengumuman dari ${r.dari}: ${r.pengumuman}.`).join(" "), tools: [tool] };
  }

  // News: "apa berita utama hari ini?"
  if (/\b(berita|news|tajuk utama|isu semasa|headlines?)\b/.test(t)) {
    const { tool, out } = await call("get_news", { count: 3 });
    const o = out as { berita?: { tajuk: string; sumber: string }[]; error?: string };
    if (!o.berita?.length) return { reply: o.error ?? "Tak dapat dapatkan berita sekarang.", tools: [tool] };
    const [top, ...rest] = o.berita;
    return {
      reply: `Berita utama: ${top.tajuk}${top.sumber ? ` (${top.sumber})` : ""}.` +
        (rest.length ? ` Juga: ${list(rest.map((b) => b.tajuk))}.` : ""),
      tools: [tool],
    };
  }

  // Location: "kami tinggal di Ipoh", "tukar lokasi ke Johor Bahru", "lokasi kita kat mana?"
  if (/\b(tinggal|duduk|pindah|lokasi|kawasan rumah|moved?|live|living|location)\b/.test(t)) {
    const place = findPlace(text);
    if (place && !/\?$/.test(t)) {
      const { tool, out } = await call("set_location", { place: place.name });
      const o = out as Row;
      if (o.ok) return { reply: `Baik, lokasi keluarga kini ${o.kawasan}, ${o.negeri}. Cuaca dan waktu solat ikut kawasan ini.`, tools: [tool] };
    }
    if (!place && /\b(tinggal|duduk|pindah|moved?|live|living) (di|ke|kat|dekat|to|in)\b|\blokasi ke\b/.test(t)) {
      return { reply: "Tuah tak kenal tempat itu. Sebut nama daerah atau bandar di Malaysia, contohnya Shah Alam, Ipoh atau Kota Kinabalu.", tools: [], final: true };
    }
    if (/\blokasi\b/.test(t) || /\btinggal\b.*\b(mana|apa)\b/.test(t)) {
      const { tool, out } = await call("get_location");
      const o = out as Row;
      return { reply: `Lokasi keluarga: ${o.kawasan}, ${o.negeri} (zon solat ${o.zon_solat}). Nak tukar, sebut "kami tinggal di" dan nama bandar.`, tools: [tool] };
    }
  }

  // Bought something: "dah beli telur dan susu"
  if (/\b(dah|sudah) (beli|dibeli)\b/.test(t)) {
    const what = after(text, /\b(beli|dibeli)\b/i);
    const items = what.split(/,|\bdan\b/i).map((s) => s.trim()).filter(Boolean);
    if (items.length) {
      const { tool, out } = await call("mark_bought", { items });
      const o = out as Row;
      if (o.ok) return { reply: `Baik, ${list(o.dibeli as string[]).toLowerCase()} ditanda sudah dibeli.`, tools: [tool] };
    }
  }

  // Prayer times: "pukul berapa maghrib?", "waktu solat hari ini"
  if (/\b(solat|sembahyang|azan|subuh|zohor|asar|maghrib|isyak|imsak|prayers?)\b/.test(t)) {
    const ahead = /\blusa\b/.test(t) ? 2 : /\b(esok|besok|tomorrow)\b/.test(t) ? 1 : 0;
    const { tool, out } = await call("get_prayer_times", { days_from_today: ahead });
    const o = out as Row;
    if (o.error) return { reply: String(o.error), tools: [tool] };
    const waktu = o.waktu as string[];
    const main = list(waktu.filter((w) => !/^(Imsak|Syuruk)/.test(w)));
    const asked = waktu.find((w) => t.includes(w.split(" ")[0].toLowerCase()));
    if (ahead > 0) {
      return {
        reply: asked ? `Waktu ${asked.replace(" ", ` ${o.hari} pukul `)}.` : `Waktu solat ${o.hari}: ${main}.`,
        tools: [tool],
      };
    }
    return {
      reply: asked
        ? `Waktu ${asked.replace(" ", " hari ini pukul ")}. Seterusnya: ${o.seterusnya}.`
        : `Waktu solat seterusnya: ${o.seterusnya}. Hari ini: ${main}.`,
      tools: [tool],
    };
  }

  // Weather: "cuaca esok macam mana?", "hujan tak hari ini?"
  if (/\b(cuaca|hujan|ribut|banjir|ramalan|panas terik)\b/.test(t)) {
    const esok = /\besok\b/.test(t);
    const { tool, out } = await call("get_weather", { days: esok ? 2 : 1 });
    const o = out as Row;
    if (o.error) return { reply: String(o.error), tools: [tool] };
    const day = (o.ramalan as Row[])[esok ? 1 : 0];
    const amaran = o.amaran as string[];
    if (!day) return { reply: "Ramalan cuaca belum ada untuk hari itu.", tools: [tool] };
    return {
      reply: `${esok ? "Esok" : "Hari ini"} di ${o.kawasan}: pagi ${String(day.pagi).toLowerCase()}, petang ${String(day.petang).toLowerCase()}, malam ${String(day.malam).toLowerCase()}. Suhu ${day.suhu}.${amaran.length ? ` Amaran MET: ${amaran[0]}.` : ""}`,
      tools: [tool],
    };
  }

  // Recipes: "nak masak apa malam ni?", "resipi ayam"
  if (/\b(resipi|masak apa|nak masak|menu|idea masakan)\b/.test(t)) {
    const query = after(text, /\bresipi\b/i);
    const { tool, out } = await call("suggest_recipes", { query });
    const rows = out as { resipi: string; minit: number; bahan_tiada: string[] }[];
    if (!rows.length) return { reply: "Tuah tiada resipi untuk itu lagi.", tools: [tool] };
    const top = rows[0];
    return {
      reply: `Cuba ${top.resipi.toLowerCase()}, lebih kurang ${top.minit} minit.${top.bahan_tiada.length ? ` Perlu beli: ${list(top.bahan_tiada)}.` : " Semua bahan ada!"}${rows[1] ? ` Atau ${rows[1].resipi.toLowerCase()}.` : ""}`,
      tools: [tool],
    };
  }

  // Completed a chore: "dah siap sapu lantai", "saya dah buang sampah"
  if (/\b(dah|sudah|siap|selesai)\b/.test(t) && !/\?$/.test(t)) {
    const { tool, out } = await call("complete_chore", { title: text });
    const o = out as Row;
    if (o.ok) return { reply: `Bagus, ${o.siapa}! "${o.tugas}" siap. Dapat ${o.mata_dapat} mata, jumlah ${o.jumlah_mata}.`, tools: [tool] };
    if (o.perlu_gambar) return { reply: `"${o.tugas}" perlukan gambar bukti. Tekan butang kamera untuk hantar gambar.`, tools: [tool] };
  }

  // Add to shopping list: "tambah gula dalam senarai", "beli telur dan susu"
  if (/\b(tambah|masukkan)\b.*\bsenarai\b|^(tolong )?beli\b|\bnak beli\b|\bkena beli\b/.test(t) && !/\bapa\b/.test(t)) {
    const what = after(text, /\b(tambah|masukkan|beli)\b/i);
    const items = what.split(/,|\bdan\b|\bdengan\b/i).map((s) => s.trim()).filter(Boolean);
    if (items.length) {
      const { tool, out } = await call("add_to_shopping_list", { items });
      const o = out as { ditambah: string[]; sudah_ada: string[] };
      const parts = [];
      if (o.ditambah.length) parts.push(`${cap(list(o.ditambah))} dah masuk senarai beli-belah.`);
      if (o.sudah_ada.length) parts.push(`${cap(list(o.sudah_ada))} memang dah ada dalam senarai.`);
      return { reply: parts.join(" "), tools: [tool] };
    }
  }

  // Reminder: "ingatkan saya bayar bil api"
  if (/\bingatkan\b/.test(t)) {
    const title = after(text, /\bingatkan\b/i);
    const { tool, out } = await call("set_reminder", { title });
    const o = out as Row;
    if (o.ok) return { reply: `Baik, Tuah akan ingatkan ${o.untuk === name ? "awak" : o.untuk}: ${o.peringatan}.`, tools: [tool] };
  }

  // Leaderboard
  if (/\b(markah|mata|kedudukan|siapa (paling )?(rajin|banyak|menang|depan))\b/.test(t)) {
    const { tool, out } = await call("get_leaderboard");
    const rows = out as { nama: string; mata: number }[];
    const top = rows[0];
    return {
      reply: top && top.mata > 0
        ? `${top.nama} di depan dengan ${top.mata} mata.${rows[1]?.mata ? ` Diikuti ${list(rows.slice(1, 3).filter((r) => r.mata > 0).map((r) => `${r.nama} ${r.mata}`))}.` : ""}`
        : "Belum ada sesiapa kumpul mata hari ini. Siapkan tugasan untuk mula!",
      tools: [tool],
    };
  }

  // Chores
  if (/\b(tugas|tugasan|kerja rumah|chore)\b/.test(t)) {
    const mine = /\b(saya|aku)\b/.test(t) || !/\b(semua|keluarga|siapa)\b/.test(t);
    const { tool, out } = await call("list_chores", mine ? { member: "saya" } : {});
    const rows = out as { tugas: string; untuk: string }[];
    if (!rows.length) return { reply: mine ? `Tiada tugasan untuk ${name} sekarang. Rehat dulu!` : "Semua tugasan dah siap. Hebat!", tools: [tool] };
    return {
      reply: mine
        ? `${name} ada ${rows.length} tugasan: ${list(rows.map((r) => r.tugas.toLowerCase()))}.`
        : `Ada ${rows.length} tugasan belum siap: ${list(rows.slice(0, 4).map((r) => `${r.tugas.toLowerCase()} (${r.untuk})`))}.`,
      tools: [tool],
    };
  }

  // Shopping list
  if (/\bsenarai (beli|barang)|\bapa (nak|kena|perlu) beli\b/.test(t)) {
    const { tool, out } = await call("get_shopping_list");
    const rows = out as { barang: string }[];
    if (rows.length) return { reply: `Dalam senarai beli-belah: ${list(rows.map((r) => r.barang))}.`, tools: [tool] };
    const low = await call("get_low_stock");
    const lows = low.out as { barang: string }[];
    return {
      reply: lows.length
        ? `Senarai masih kosong, tapi ${list(lows.map((r) => r.barang.toLowerCase()))} hampir habis. Nak Tuah tambah?`
        : "Senarai beli-belah kosong, dan stok dapur cukup.",
      tools: [tool, low.tool],
    };
  }

  // Spending from receipts
  if (/\b(belanja|perbelanjaan|spend|spending)\b/.test(t)) {
    const { tool, out } = await call("get_spending");
    const o = out as { bulan: string; jumlah: string; bilangan_resit: number; bulan_lepas: string };
    return {
      reply: o.bilangan_resit
        ? `Belanja dapur ${o.bulan}: ${o.jumlah} dari ${o.bilangan_resit} resit. Bulan lepas: ${o.bulan_lepas}.`
        : "Belum ada resit bulan ini. Imbas resit di skrin Dapur.",
      tools: [tool],
    };
  }

  // Pantry
  if (/\b(dapur|peti|stok|habis|luput|ada lagi)\b/.test(t)) {
    const { tool, out } = await call("get_low_stock");
    const rows = out as { barang: string; sebab: string }[];
    return {
      reply: rows.length
        ? `Perlu perhatian: ${list(rows.map((r) => `${r.barang.toLowerCase()} (${r.sebab})`))}.`
        : "Stok dapur cukup, tiada yang hampir habis atau luput.",
      tools: [tool],
    };
  }

  // Appliances
  if (/\b(servis|waranti|warranty|aircond|penghawa|peti ais|mesin basuh|penapis|alat)\b/.test(t)) {
    const { tool, out } = await call("get_due_items");
    const rows = out as { alat: string; servis_hari_lagi: number | null; waranti_hari_lagi: number | null }[];
    if (!rows.length) return { reply: "Semua peralatan okey. Tiada servis atau waranti yang hampir tamat.", tools: [tool] };
    const inDays = (n: number) => (n === 0 ? "hari ini" : n === 1 ? "esok" : `dalam ${n} hari`);
    const say = rows.map((r) =>
      r.servis_hari_lagi !== null && r.servis_hari_lagi < 0 ? `${r.alat} lewat servis ${-r.servis_hari_lagi} hari`
      : r.servis_hari_lagi !== null && r.servis_hari_lagi <= 14 ? `${r.alat} perlu servis ${inDays(r.servis_hari_lagi)}`
      : `waranti ${r.alat} tamat ${inDays(r.waranti_hari_lagi ?? 0)}`);
    return { reply: `${cap(list(say))}.`, tools: [tool] };
  }

  // Calendar
  if (/\b(jadual|acara|kalendar|temujanji|esok|minggu ni|program)\b/.test(t)) {
    const esok = /\besok\b/.test(t);
    const { tool, out } = await call("list_events", esok ? { start_in_days: 1, days: 1 } : { days: 7 });
    const rows = out as { tajuk: string; bila: string }[];
    return {
      reply: rows.length
        ? `${esok ? "Esok ada" : "Ada"} ${rows.length} acara: ${list(rows.slice(0, 3).map((r) => `${r.tajuk}, ${esok ? r.bila.split(", ").pop() : r.bila}`))}.`
        : esok ? "Esok tiada acara dalam kalendar." : "Tiada acara dalam kalendar untuk minggu ini.",
      tools: [tool],
    };
  }

  // Today summary
  if (/\b(hari ini|harini|ringkasan|apa cerita|briefing|taklimat|selamat pagi)\b/.test(t)) {
    const { tool, out } = await call("get_today_summary");
    const o = out as {
      tugasan: unknown[]; acara: { tajuk: string }[]; stok_rendah: unknown[]; alat: unknown[];
      cuaca: { ramalan?: { ringkasan: string; suhu: string }[] }; solat: { seterusnya?: string };
    };
    const bits = [`${o.tugasan.length} tugasan belum siap`];
    if (o.acara.length) bits.push(`acara: ${list(o.acara.map((e) => e.tajuk))}`);
    if (o.stok_rendah.length) bits.push(`${o.stok_rendah.length} barang dapur perlu dibeli`);
    if (o.alat.length) bits.push(`${o.alat.length} alat perlu perhatian`);
    const cuaca = o.cuaca.ramalan?.[0];
    const extra = [
      cuaca ? `Cuaca: ${cuaca.ringkasan.toLowerCase()}, ${cuaca.suhu}.` : "",
      o.solat.seterusnya ? `Solat seterusnya: ${o.solat.seterusnya}.` : "",
    ].filter(Boolean).join(" ");
    return { reply: `Hari ini ada ${list(bits)}.${extra ? ` ${extra}` : ""}`, tools: [tool] };
  }

  // Time
  if (/\b(pukul berapa|jam berapa|hari apa|tarikh)\b/.test(t)) {
    const { tool, out } = await call("get_time");
    const o = out as { tarikh: string; masa: string };
    return { reply: `Sekarang pukul ${o.masa}, ${o.tarikh}.`, tools: [tool] };
  }

  // Greeting
  if (/^(hai|hi|helo|hello|assalamualaikum|salam|tuah)\b/.test(t)) {
    return { reply: `Hai ${name}! Tuah sedia. Tanya tentang tugasan, dapur, jadual, cuaca, waktu solat atau peralatan rumah.`, tools: [] };
  }

  if (/\b(terima kasih|thanks|tq)\b/.test(t)) return { reply: `Sama-sama, ${name}!`, tools: [] };

  return {
    reply: "Tuah belum faham soalan itu dalam mod luar talian. Cuba tanya tentang tugasan, dapur, resipi, jadual, cuaca, waktu solat atau peralatan. Soalan umum boleh dijawab bila otak ILMU dipasang.",
    tools: [],
  };
}
