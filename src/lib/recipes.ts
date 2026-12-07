/**
 * Built-in Malaysian home recipes. Tuah suggests the ones the family can cook with what is in the
 * pantry. Ingredient names match pantry names loosely (lower case, partial words).
 */
export type Recipe = { name: string; minutes: number; ingredients: string[]; steps: string[] };

export const RECIPES: Recipe[] = [
  { name: "Nasi lemak", minutes: 45, ingredients: ["beras", "santan", "telur", "bawang merah", "ikan bilis", "kacang", "timun"],
    steps: ["Masak beras dengan santan, garam dan daun pandan.", "Rebus telur, goreng ikan bilis dan kacang.", "Tumis sambal bawang dan cili kering.", "Hidang dengan timun."] },
  { name: "Telur dadar", minutes: 10, ingredients: ["telur", "bawang merah", "minyak masak", "cili"],
    steps: ["Pukul telur dengan garam.", "Masukkan hirisan bawang dan cili.", "Goreng dalam minyak panas sampai keemasan."] },
  { name: "Ayam masak kicap", minutes: 40, ingredients: ["ayam", "kicap manis", "bawang merah", "bawang putih", "minyak masak"],
    steps: ["Goreng ayam separuh masak.", "Tumis bawang merah dan bawang putih.", "Masukkan ayam, kicap manis dan sedikit air.", "Reneh sampai kuah pekat."] },
  { name: "Kari ayam", minutes: 50, ingredients: ["ayam", "santan", "serbuk kari", "bawang merah", "kentang", "minyak masak"],
    steps: ["Tumis bawang dan serbuk kari sampai naik bau.", "Masukkan ayam dan kentang.", "Tuang santan, reneh 30 minit."] },
  { name: "Nasi goreng kampung", minutes: 20, ingredients: ["beras", "telur", "bawang merah", "ikan bilis", "cili", "minyak masak"],
    steps: ["Guna nasi sejuk semalam.", "Tumis bawang, cili dan ikan bilis.", "Masukkan telur, kemudian nasi.", "Gaul rata dan perasakan."] },
  { name: "Bubur nasi ayam", minutes: 40, ingredients: ["beras", "ayam", "bawang merah", "halia"],
    steps: ["Rebus ayam untuk stok.", "Masak beras dalam stok sampai lembut.", "Carik ayam, tabur bawang goreng."] },
  { name: "Lempeng pisang", minutes: 20, ingredients: ["tepung", "pisang", "gula", "telur", "minyak masak"],
    steps: ["Lenyek pisang.", "Gaul dengan tepung, gula dan telur.", "Masak atas kuali leper sampai garing."] },
  { name: "Air teh tarik", minutes: 10, ingredients: ["teh", "susu", "gula"],
    steps: ["Bancuh teh pekat.", "Masukkan susu dan gula.", "Tarik dari satu cawan ke cawan lain sampai berbuih."] },
  { name: "Sayur campur goreng", minutes: 15, ingredients: ["sayur", "bawang putih", "sos tiram", "minyak masak"],
    steps: ["Tumis bawang putih.", "Masukkan sayur keras dahulu, kemudian yang lembut.", "Perasakan dengan sos tiram."] },
  { name: "Mi goreng mamak", minutes: 25, ingredients: ["mi kuning", "telur", "kicap manis", "sayur", "bawang merah", "minyak masak"],
    steps: ["Tumis bawang.", "Masukkan telur dan sayur.", "Masukkan mi dan kicap, goreng atas api besar."] },
  // Popular home dishes from Malaysian cooking videos, written in our own words.
  { name: "Ayam masak merah", minutes: 50, ingredients: ["ayam", "bawang merah", "bawang putih", "cili kering", "sos tomato", "santan", "minyak masak"],
    steps: ["Perap ayam dengan kunyit dan garam, goreng separuh masak.", "Kisar bawang dan cili kering, tumis sampai pecah minyak.", "Masukkan sos tomato, sedikit gula dan santan.", "Masukkan ayam, reneh sampai kuah pekat."] },
  { name: "Daging masak hitam", minutes: 60, ingredients: ["daging", "kicap manis", "bawang merah", "bawang putih", "halia", "serai", "minyak masak"],
    steps: ["Rebus daging sampai empuk.", "Tumis bawang, halia dan serai yang dikisar.", "Masukkan daging, kicap manis dan air rebusan.", "Reneh sampai kuah hitam berkilat."] },
  { name: "Nasi ayam", minutes: 60, ingredients: ["beras", "ayam", "bawang putih", "halia", "timun", "kicap manis"],
    steps: ["Rebus ayam dengan halia, simpan air rebusan.", "Tumis bawang putih, masukkan beras dan masak dengan air rebusan.", "Goreng atau panggang ayam yang direbus.", "Hidang dengan timun, sos cili dan kicap."] },
  { name: "Sambal tumis ikan bilis", minutes: 30, ingredients: ["ikan bilis", "cili kering", "bawang merah", "bawang putih", "gula", "minyak masak"],
    steps: ["Rendam dan kisar cili kering bersama bawang.", "Goreng ikan bilis sampai rangup, ketepikan.", "Tumis cili kisar dengan api perlahan sampai pecah minyak.", "Masukkan gula, garam dan ikan bilis."] },
  { name: "Asam pedas ikan", minutes: 35, ingredients: ["ikan", "asam jawa", "cili kering", "bawang merah", "bendi", "minyak masak"],
    steps: ["Tumis bawang dan cili kisar sampai garing.", "Masukkan air asam jawa dan didihkan.", "Masukkan bendi, kemudian ikan.", "Perasakan dengan garam dan gula."] },
  { name: "Sup ayam", minutes: 40, ingredients: ["ayam", "kentang", "lobak merah", "bawang merah", "bawang putih", "halia"],
    steps: ["Tumis bawang, bawang putih dan halia dengan rempah sup.", "Masukkan ayam dan air, didihkan.", "Masukkan kentang dan lobak merah.", "Reneh sampai lembut, tabur daun sup."] },
  { name: "Ikan goreng berlada", minutes: 25, ingredients: ["ikan", "cili", "bawang merah", "bawang putih", "minyak masak"],
    steps: ["Lumur ikan dengan kunyit dan garam, goreng garing.", "Tumbuk cili dan bawang kasar.", "Tumis sampai wangi, perasakan.", "Siram atas ikan."] },
  { name: "Bihun goreng", minutes: 20, ingredients: ["bihun", "telur", "sayur", "bawang putih", "kicap", "minyak masak"],
    steps: ["Rendam bihun sampai lembut.", "Tumis bawang putih dan cili kisar.", "Masukkan telur, sayur dan bihun.", "Perasakan dengan kicap dan gaul rata."] },
  { name: "Mee rebus", minutes: 45, ingredients: ["mi kuning", "kentang", "udang kering", "bawang merah", "telur", "taugeh"],
    steps: ["Rebus dan lenyek kentang untuk pekatkan kuah.", "Tumis bawang dan udang kering kisar.", "Masukkan air dan kentang lenyek, reneh.", "Celur mi dan taugeh, siram kuah, hias dengan telur rebus."] },
  { name: "Cucur udang", minutes: 25, ingredients: ["tepung", "udang", "bawang merah", "taugeh", "daun bawang", "minyak masak"],
    steps: ["Bancuh tepung dengan air dan sedikit kunyit.", "Masukkan udang, bawang, taugeh dan daun bawang.", "Sudukan ke dalam minyak panas.", "Goreng sampai keemasan."] },
  { name: "Kek batik", minutes: 30, ingredients: ["biskut marie", "mentega", "susu pekat", "serbuk koko", "telur"],
    steps: ["Cairkan mentega dengan susu pekat dan serbuk koko.", "Masukkan telur, kacau atas api perlahan sampai pekat.", "Gaul dengan biskut yang dipatah-patahkan.", "Tekan dalam bekas, sejukkan dalam peti sejuk."] },
  { name: "Pengat pisang", minutes: 25, ingredients: ["pisang", "santan", "gula melaka", "daun pandan"],
    steps: ["Rebus gula melaka dengan daun pandan.", "Masukkan santan dan sedikit garam.", "Masukkan pisang yang dipotong.", "Reneh sebentar, jangan sampai santan pecah."] },
  { name: "Kuey teow goreng", minutes: 20, ingredients: ["kuey teow", "telur", "taugeh", "kicap", "bawang putih", "minyak masak"],
    steps: ["Tumis bawang putih dan cili kisar.", "Masukkan telur, kemudian kuey teow.", "Masukkan kicap dan taugeh.", "Goreng atas api besar sampai wangi."] },
  { name: "Sambal sotong", minutes: 35, ingredients: ["sotong", "cili kering", "bawang merah", "asam jawa", "gula", "minyak masak"],
    steps: ["Tumis cili kisar dan bawang sampai pecah minyak.", "Masukkan air asam jawa, gula dan garam.", "Masukkan sotong, masak sekejap supaya tidak liat."] },
];

/** Malaysian cooking channels the family likes; links are YouTube searches, nothing is copied. */
export const CREATORS = ["Khairul Aming", "Che Sayang"];

/** A YouTube search for the dish (optionally from one creator), to watch someone cook it. */
export const videoUrl = (name: string, creator?: string) =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(creator ? `${name} ${creator}` : `resipi ${name}`)}`;

const n = (s: string) => s.toLowerCase().trim();

/** True if a pantry item name covers an ingredient ("Bawang merah" covers "bawang merah"). */
export const hasIngredient = (pantry: string[], ing: string) =>
  pantry.some((p) => n(p).includes(n(ing)) || n(ing).includes(n(p)));

export function suggest(pantryInStock: string[], query = "") {
  const q = n(query);
  return RECIPES
    .filter((r) => !q || n(r.name).includes(q) || r.ingredients.some((i) => q.includes(n(i))))
    .map((r) => {
      const ada = r.ingredients.filter((i) => hasIngredient(pantryInStock, i));
      const tiada = r.ingredients.filter((i) => !ada.includes(i));
      return { ...r, ada, tiada, score: ada.length / r.ingredients.length, named: Boolean(q) && n(r.name).includes(q) };
    })
    // Asked-for dish first, then the one with most ingredients in stock, then the quickest.
    .sort((a, b) => Number(b.named) - Number(a.named) || b.score - a.score || a.minutes - b.minutes);
}
