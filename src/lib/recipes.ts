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
];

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
