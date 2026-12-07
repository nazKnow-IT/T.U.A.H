# TUAH — Build Phases

ILMUcode: Jom Bina · build week 1–7 Dec 2026 · updated: Sat 5 Dec

**Rule for the whole build:** everything works *without* the ILMU key, using an offline
"brain" and the browser's own speech. When `ILMU_API_KEY` is added, the same app switches
to ILMU for chat, speech-to-text, text-to-speech and vision. No code change needed.

| Who | Meaning |
|---|---|
| **Claude** | I build it |
| **You** | Needs you (an account, a key, a real family member) |

---

## Phase 0 — Foundation (Fri 4 Dec) · Claude
- [x] Next.js 16 + TypeScript + Tailwind 4 app in `tuah-app/`, git repo
- [x] "Songket Circuit" design tokens (colours, fonts) from the UI page
- [x] Data layer: local JSON store now, Supabase later (same code)
- [x] Seed family: Mak, Ayah, Kakak, Adik, Tok
- [x] **AI switch** `src/lib/ai/`: `offline` brain now → `ilmu` brain when the key exists
- [x] `/api/status` shows which brain is active

## Phase 1 — Tuah voice shell (Fri–Sat) · Claude
- [x] Animated orb (idle / listen / think / speak), tinted per family member
- [x] "Hai, siapa tu?" member picker
- [x] PIN for parents (first parent sets it; 4–6 digits; per device, 30 days; "Kunci" locks)
- [x] Mon 7 Dec: replaced by a PIN for **every** member ("Siapa anda?" screen, server checks the
      signed-in person on every request, "Ingat saya" 30 days or 10-min idle sign-out, parents reset PINs)
- [x] Mon 7 Dec: animated splash screen on first open
- [x] Hold-to-talk + text box; transcript bubbles
- [x] Speech without the key: browser speech recognition + browser voice (ms-MY)
- [x] Offline brain understands common Malay commands and calls the same tools

## Phase 2 — Skills (Sat 5 Dec) · Claude
- [x] **Rumah** `/rumah`: today, next prayer, weather, events, reminders, what needs attention
- [x] **Tugasan** `/tugasan`: chores, points, leaderboard, photo proof (AI check when key exists),
      parents add chores; daily/weekly chores come back by themselves
- [x] **Dapur** `/dapur`: pantry with +/−, low stock, shopping list, recipe ideas from what is in stock
      (built-in Malaysian recipe set; no DapurKita source was found, swap in later if there is one)
- [x] **Cuaca** `/cuaca`: MET Malaysia 7-day forecast + warnings for the family's state (data.gov.my)
      and today's prayer times (JAKIM e-Solat)
- [x] **Alat** `/alat`: appliances, warranty and service due dates, "Dah servis"
- [x] 24 tools: + weather, prayer times, recipes, mark bought, pantry qty, finish reminder;
      the offline brain understands them too. Photo proof is its own upload (`/api/chores/photo`)

## Phase 3 — Online (Sat night) · You + Claude
- [x] GitHub repo: https://github.com/nazKnow-IT/T.U.A.H (Phases 0–2 pushed)
- [x] Supabase: free plan was full (2 projects), so TUAH lives in its own `tuah` schema inside the
      dapurkita project. Schema created (9 tables, RLS on, server-only access)
- [x] `tuah` exposed in Data API, secret key in `.env.local`. Tested: app runs on Supabase, data
      saves; the public (anon) key gets "permission denied for schema tuah"
- [x] Vercel project `tuah` linked to the repo (every push to `main` deploys), functions in Singapore
      (`sin1`, next to Supabase). Env: `SUPABASE_URL`, `SUPABASE_SCHEMA`, `SUPABASE_SERVICE_ROLE_KEY`
- [x] Live: **https://tuah-five.vercel.app**: all screens, Supabase store, weather, prayer, PIN tested
- [ ] **You:** open the live link on your phone, set the parent PIN, try voice
- Note: local dev (`.env.local`) uses the same Supabase data as the live site

## Phase 4 — Switch on ILMU (when the key arrives) · You + Claude
- [x] **You:** put the key in `.env.local` and Vercel as `ILMU_API_KEY` (never in chat)
- [x] **Claude:** tested on Sun 6 Dec: chat + tools (`ilmu-mini-v3.3`, 1–3 s), TTS (`ilmu-tts-v2.1`,
      mp3 in 1.4 s), STT (`ilmu-asr-v4.2`, word-perfect in 0.8 s), photo check (`ilmu-vision-v1.3`, 0.9 s)
- [x] Photo check moved from mini to `ilmu-vision-v1.3`: mini passed an app screenshot as
      "lipat kain" proof, vision rejected it
- [x] Prompt tuned: always call tools for family data, max 2 short sentences, no markdown; only
      the last 15 min of chat is sent (old answers were being copied); replies trimmed for speech
- [x] Clear commands ("dah beli", "dah siap", "tambah ... senarai", "ingatkan") use the exact
      command parser even with ILMU, because mini sometimes said "done" without doing it
- [x] Receipt scan (`ilmu-vision-v1.3`) on Dapur: reads items and quantities, matches them to
      the pantry and shopping list, family confirms before saving. Tested on a Mydin receipt
- [x] Prayer times for esok / lusa / up to 6 days (e-Solat week data)
- [x] Mon 7 Dec: **JARVIS mode**: questions get 4–7 sentences (answer, details, next step) shown as a
      readout card with sources; commands stay short
- [x] Mon 7 Dec: **Taklimat pagi** button: the server fetches today's summary first so the model
      cannot invent chores or prayer times (it did once in testing before this fix)
- [x] Mon 7 Dec: **Belanja bulanan**: receipt total and date read by vision, saved on confirm,
      Dapur card by shop vs last month, `get_spending` tool for voice
- [x] Mon 7 Dec: 24 recipes (14 more), "Tonton cara masak" opens a YouTube search
- [x] Weather always returns 3+ days labelled hari ini / esok / lusa (mini answered "esok" from
      today's forecast)
- [x] **Lokasi**: anyone in the family sets the location (Cuaca screen or voice, "kami tinggal di
      Ipoh"). 168 MET districts mapped to state + JAKIM zone (`src/lib/places.ts`); weather,
      warnings and prayer times follow it
- [x] **Ready before the key:** every ILMU call is logged in `tuah.ilmu_usage` (counts only, no
      audio or text), shown on `/api/status`; daily cap `ILMU_DAILY_LIMIT` (default 300), past it
      Tuah uses the offline brain + browser speech. ILMU speak/listen need a family member (and PIN)
- [ ] Watch the RM 20 credit (usage log on `/api/status`)

## Phase 5 — Real family + submission (Sun 6 – Mon 7 Dec) · You + Claude
- [ ] **You:** each family member uses Tuah for a day (this is the "real user" proof)
- [x] **Claude:** phone-size polish (header, suggestions row, sticky ask box, no "0" while loading)
- [x] **Claude:** `README.md` with screenshots, `docs/DEMO.md` 2-minute demo script
- [ ] **Claude:** fix what the family hits
- [ ] **You:** record the 2-minute demo (script: `docs/DEMO.md`)
- [ ] Submit: live link + GitHub repo + video + proof, before **7 Dec 11 PM**
