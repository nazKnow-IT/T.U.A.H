/**
 * Where the family lives. Each place is a MET Malaysia forecast district (data.gov.my, "Ds"
 * locations) with its state (for weather warnings) and its JAKIM e-Solat prayer zone.
 * Safe to import in the browser: no secrets, no server code.
 */
export type Place = { name: string; state: string; zone: string };

const P = (state: string, zone: string, names: string[]): Place[] => names.map((name) => ({ name, state, zone }));

export const PLACES: Place[] = [
  ...P("Johor", "JHR02", ["Johor Bahru", "Kota Tinggi", "Kulai", "Mersing"]),
  ...P("Johor", "JHR03", ["Kluang", "Pontian"]),
  ...P("Johor", "JHR04", ["Batu Pahat", "Muar", "Segamat", "Tangkak"]),
  ...P("Kedah", "KDH01", ["Kota Setar", "Kubang Pasu", "Pokok Sena"]),
  ...P("Kedah", "KDH02", ["Kuala Muda", "Pendang", "Yan"]),
  ...P("Kedah", "KDH03", ["Padang Terap", "Sik"]),
  ...P("Kedah", "KDH04", ["Baling"]),
  ...P("Kedah", "KDH05", ["Bandar Baharu", "Kulim"]),
  ...P("Kedah", "KDH06", ["Langkawi"]),
  ...P("Kelantan", "KTN01", ["Bachok", "Kota Bharu", "Kuala Krai", "Machang", "Pasir Mas", "Pasir Puteh", "Tanah Merah", "Tumpat"]),
  ...P("Kelantan", "KTN02", ["Gua Musang", "Jeli"]),
  ...P("Melaka", "MLK01", ["Alor Gajah", "Jasin", "Melaka Tengah"]),
  ...P("Negeri Sembilan", "NGS01", ["Jempol", "Tampin"]),
  ...P("Negeri Sembilan", "NGS02", ["Jelebu", "Kuala Pilah", "Rembau"]),
  ...P("Negeri Sembilan", "NGS03", ["Port Dickson", "Seremban"]),
  ...P("Pahang", "PHG02", ["Kuantan", "Pekan"]),
  ...P("Pahang", "PHG03", ["Bera", "Jerantut", "Maran", "Temerloh"]),
  ...P("Pahang", "PHG04", ["Bentong", "Lipis", "Raub"]),
  ...P("Pahang", "PHG06", ["Tanah Tinggi Cameron"]),
  ...P("Pahang", "PHG07", ["Rompin"]),
  ...P("Perak", "PRK01", ["Batang Padang", "Muallim"]),
  ...P("Perak", "PRK02", ["Kampar", "Kinta", "Kuala Kangsar"]),
  ...P("Perak", "PRK03", ["Hulu Perak"]),
  ...P("Perak", "PRK05", ["Bagan Datuk", "Hilir Perak", "Manjung", "Perak Tengah"]),
  ...P("Perak", "PRK06", ["Kerian", "Larut, Matang Dan Selama", "Selama"]),
  ...P("Perlis", "PLS01", ["Perlis"]),
  ...P("Pulau Pinang", "PNG01", ["Barat Daya", "Seberang Perai Selatan", "Seberang Perai Tengah", "Seberang Perai Utara", "Timur Laut"]),
  ...P("Sabah", "SBH01", ["Kinabatangan", "Sandakan"]),
  ...P("Sabah", "SBH02", ["Beluran", "Labuk & Sugut", "Telupid", "Tongod"]),
  ...P("Sabah", "SBH03", ["Kunak", "Lahad Datu", "Semporna"]),
  ...P("Sabah", "SBH04", ["Kalabakan", "Tawau"]),
  ...P("Sabah", "SBH05", ["Kota Marudu", "Kudat", "Pitas"]),
  ...P("Sabah", "SBH07", ["Kota Belud", "Kota Kinabalu", "Papar", "Penampang", "Putatan", "Ranau", "Tuaran"]),
  ...P("Sabah", "SBH08", ["Keningau", "Nabawan", "Sook", "Tambunan"]),
  ...P("Sabah", "SBH09", ["Beaufort", "Kuala Penyu", "Membakut", "Sipitang", "Tenom"]),
  ...P("Sarawak", "SWK01", ["Lawas", "Limbang"]),
  ...P("Sarawak", "SWK02", ["Bario", "Beluru", "Marudi", "Miri", "Subis", "Telang Usan"]),
  ...P("Sarawak", "SWK03", ["Belaga", "Bintulu", "Sebauh", "Tatau"]),
  ...P("Sarawak", "SWK04", ["Bukit Mabong", "Dalat", "Kanowit", "Kapit", "Mukah", "Selangau", "Sibu", "Song"]),
  ...P("Sarawak", "SWK05", ["Daro", "Julau", "Matu", "Meradong", "Pakan", "Sarikei", "Tanjung Manis"]),
  ...P("Sarawak", "SWK06", ["Betong", "Kabong", "Lingga", "Lubok Antu", "Pantu", "Pusa", "Saratok", "Sri Aman"]),
  ...P("Sarawak", "SWK07", ["Asajaya", "Gedong", "Samarahan", "Sebuyau", "Serian", "Simunjan", "Tebedu"]),
  ...P("Sarawak", "SWK08", ["Bau", "Kuching", "Lundu", "Siburan"]),
  ...P("Selangor", "SGR01", ["Gombak", "Hulu Langat", "Hulu Selangor", "Petaling", "Sepang"]),
  ...P("Selangor", "SGR02", ["Kuala Selangor", "Sabak Bernam"]),
  ...P("Selangor", "SGR03", ["Klang", "Kuala Langat"]),
  ...P("Terengganu", "TRG01", ["Kuala Nerus", "Kuala Terengganu", "Marang"]),
  ...P("Terengganu", "TRG02", ["Besut", "Setiu"]),
  ...P("Terengganu", "TRG03", ["Hulu Terengganu"]),
  ...P("Terengganu", "TRG04", ["Dungun", "Kemaman"]),
  ...P("Wilayah Persekutuan", "WLY01", ["Kuala Lumpur", "Putrajaya"]),
  ...P("Wilayah Persekutuan", "WLY02", ["Labuan"]),
];

/** Towns people say, mapped to their forecast district. */
const TOWNS: Record<string, string> = {
  "shah alam": "Petaling", "petaling jaya": "Petaling", "pj": "Petaling", "subang": "Petaling",
  "subang jaya": "Petaling", "puchong": "Petaling", "seri kembangan": "Petaling", "damansara": "Petaling",
  "bangi": "Hulu Langat", "kajang": "Hulu Langat", "cheras": "Hulu Langat", "semenyih": "Hulu Langat",
  "ampang": "Hulu Langat", "cyberjaya": "Sepang", "dengkil": "Sepang", "rawang": "Gombak",
  "selayang": "Gombak", "batu caves": "Gombak", "kuala kubu bharu": "Hulu Selangor",
  "port klang": "Klang", "banting": "Kuala Langat", "kl": "Kuala Lumpur", "ipoh": "Kinta",
  "batu gajah": "Kinta", "taiping": "Larut, Matang Dan Selama", "teluk intan": "Hilir Perak",
  "tapah": "Batang Padang", "tanjung malim": "Muallim", "slim river": "Muallim", "sitiawan": "Manjung",
  "lumut": "Manjung", "grik": "Hulu Perak", "gerik": "Hulu Perak", "parit buntar": "Kerian",
  "alor setar": "Kota Setar", "alor star": "Kota Setar", "sungai petani": "Kuala Muda",
  "georgetown": "Timur Laut", "george town": "Timur Laut", "penang": "Timur Laut", "pulau pinang": "Timur Laut",
  "butterworth": "Seberang Perai Utara", "bukit mertajam": "Seberang Perai Tengah", "nibong tebal": "Seberang Perai Selatan",
  "bayan lepas": "Barat Daya", "melaka": "Melaka Tengah", "malacca": "Melaka Tengah", "nilai": "Seremban",
  "skudai": "Johor Bahru", "iskandar puteri": "Johor Bahru", "pasir gudang": "Johor Bahru", "jb": "Johor Bahru",
  "cameron highlands": "Tanah Tinggi Cameron", "genting": "Bentong", "kuala lipis": "Lipis",
  "kangar": "Perlis", "arau": "Perlis", "kk": "Kota Kinabalu", "kota kinabalu": "Kota Kinabalu",
  "kuala terengganu": "Kuala Terengganu", "kt": "Kuala Terengganu", "chukai": "Kemaman",
};

export const PLACE_STATES = [...new Set(PLACES.map((p) => p.state))].sort();

/** Finds a place from what someone typed or said: "Johor Bahru", "shah alam", "kami di Ipoh". */
export function findPlace(text: string): Place | null {
  const t = ` ${text.toLowerCase().replace(/[^a-z&, ]/g, " ").replace(/\s+/g, " ")} `;
  const byName = (name: string) => PLACES.find((p) => p.name.toLowerCase() === name.toLowerCase()) ?? null;
  // Longest match first, so "Kuala Terengganu" wins over "Terengganu" and "Hulu Langat" over "Langat".
  const names = [...PLACES.map((p) => p.name), ...Object.keys(TOWNS)].sort((a, b) => b.length - a.length);
  for (const n of names) {
    if (t.includes(` ${n.toLowerCase()} `) || t.includes(` ${n.toLowerCase()},`)) {
      return byName(TOWNS[n.toLowerCase()] ?? n);
    }
  }
  return null;
}
