# TUAH: pembantu suara keluarga

TUAH is a voice assistant for a Malaysian family that speaks Malay. Press the orb and say
*"Dah siap sapu lantai"*, *"Tambah gula dalam senarai"* or *"Bila waktu maghrib?"*, and
Tuah does it: it marks chores done, gives points, keeps the pantry and shopping list,
reads the MET Malaysia weather and JAKIM prayer times, and reminds you when the aircond
needs a service.

Built for **ILMUcode: Jom Bina** (1–7 Dec 2026).

**Live:** https://tuah-five.vercel.app

| Tuah | Talking | Home |
|---|---|---|
| ![Tuah](docs/screenshots/1-tuah.jpg) | ![Bercakap](docs/screenshots/2-bercakap.jpg) | ![Rumah](docs/screenshots/3-rumah.jpg) |

| Chores | Kitchen | Weather and prayer | Appliances |
|---|---|---|---|
| ![Tugasan](docs/screenshots/4-tugasan.jpg) | ![Dapur](docs/screenshots/5-dapur.jpg) | ![Cuaca](docs/screenshots/6-cuaca.jpg) | ![Alat](docs/screenshots/7-alat.jpg) |

## What it does

- **Sign in:** a short animated intro, then *"Siapa anda?"*: each person picks their name and
  types their own PIN, so Adik cannot use Kakak's account.
- **Tuah (voice):** one orb for the whole family, in the signed-in person's colour. Talk or
  type, in Malay or English. Questions get a fuller, JARVIS-style answer (main answer, the
  details, a next step) shown as a readout card with the data sources; commands stay short.
- **Berita hari ini:** *"Apa berita utama hari ini?"*: Tuah reads today's top Malaysian
  headlines (Google News Malaysia in Malay, Berita Harian as backup) and names the main story
  and its paper. The morning briefing ends with the top headline.
- **Paparan berita (JARVIS news wall):** after a news answer, the story opens as six panels:
  a full review, coverage statistics (articles per paper, the last 7 days), numbers in the
  news, who said what, related topics (tap one to open its own wall) and what to read and
  watch. The statistics are counted from real articles; ILMU writes the text panels from those
  headlines only, and numbers not found in a headline are dropped.
- **JARVIS walls for recipes and questions:** a recipe question (*"Resipi nasi lemak"*) opens
  panels for the dish, what is in the family's kitchen (✓/✗, one tap to add the rest to the
  list), the steps, tips, videos and similar dishes. A general question (*"Apa itu
  paracetamol?"*) opens an explanation, the Wikipedia summary and picture, key facts, numbers,
  a safety note for medicine and health, related topics and videos.

| News wall | Knowledge wall | Recipe wall |
|---|---|---|
| ![Berita](docs/screenshots/8-berita-laptop.jpg) | ![Paracetamol](docs/screenshots/12-maklumat-paracetamol.jpg) | ![Nasi lemak](docs/screenshots/13-resipi-nasi-lemak.jpg) |
- **Pengumuman and pesanan:** anyone in the family can send a notice to everyone
  (*"Tuah, umumkan kepada semua: kemas bilik sebelum maghrib"*) or a personal message to one
  person (*"Tuah, beritahu Adik supaya basuh baju sebelum asar"*), by voice or with the
  *Pengumuman atau pesanan* button and a *Kepada* picker. The receiver sees it at the top of
  the Tuah screen, hears Tuah read it, and taps *Baik, faham*. A personal message is shown
  only to the receiver and the sender, and the sender sees who has read it and who is still
  waiting. The morning briefing mentions unread messages first.
- **Penggunaan keluarga:** the Rumah screen shows how the family used Tuah in the last 7 days,
  counted from the saved records: commands per person and per day, chores done and points,
  announcements and how often they were read, receipts scanned, and calls to each ILMU model.
- **Chat history:** each person's conversation with Tuah is kept and shown again next time,
  under *Hari ini* / *Semalam* headings. Only that person sees it, and they can clear it.
- **Send Tuah a photo:** tap the camera in the ask box (*"Apa ni? Boleh masak apa?"*). ILMU
  Vision looks at it and answers, knowing what is in the pantry. The photo is not stored.
- **Taklimat pagi:** one tap (or *"Selamat pagi Tuah"*): weather, next prayer, your chores,
  today's events and what is running out, spoken in under a minute, from the family's real data.
- **Rumah:** today at a glance: next prayer, weather, events, reminders, what needs attention.
- **Tugasan:** chores with points and a leaderboard. Photo proof for chores that need it.
  Daily and weekly chores come back by themselves. Parents add chores.
- **Dapur:** pantry with low-stock and expiry flags, a shared shopping list, and recipe
  ideas from what is in stock: 24 Malaysian dishes, ranked by what you have, each showing what is
  missing. Tap ingredients (*Ayam*, *Santan*) to see only dishes that use them. Each dish links to
  YouTube cooking videos (all, Khairul Aming, Che Sayang). **Imbas resit:** photograph a
  shop receipt, ILMU Vision reads the items, the family checks the list, the pantry goes up
  and bought items leave the shopping list. **Belanja bulan ini:** the receipt total is
  recorded; Dapur shows this month's spending by shop against last month, and Tuah answers
  *"Berapa belanja dapur bulan ni?"*
- **Cuaca:** MET Malaysia 7-day forecast and warnings for the family's state
  (api.data.gov.my), plus prayer times for today and the week ahead (JAKIM e-Solat).
- **Lokasi:** anyone in the family can set where they live, on the Cuaca screen or by voice
  (*"Kami tinggal di Ipoh"*). All 168 MET districts are mapped to their state and JAKIM zone,
  and common towns (Shah Alam, Bangi, Georgetown...) are understood.
- **Alat:** appliances with warranty end and next service date.

Tuah has 30 tools (add chore, complete chore, add to shopping list, mark bought, set pantry
quantity, spending, weather, prayer times, recipes, set reminder, add event, set location, send announcement, and more). The same tools
are used by voice, by text and by the buttons on each screen.

## Two brains, one app

TUAH works with **no API key at all**, and switches to ILMU when a key is added. No code change.

| | No `ILMU_API_KEY` | With `ILMU_API_KEY` |
|---|---|---|
| Understanding | Offline brain: Malay rules that call the same tools | `ilmu-mini-v3.3` with tool calling |
| Listening | Browser speech recognition (ms-MY) | `ilmu-asr-v4.2` |
| Speaking | Browser voice | `ilmu-tts-v2.1` |
| Photo proof | Accepted | Checked by ILMU vision |
| Receipt scan | Not available (add items by hand) | Read by ILMU vision |
| Photo questions | Not available | Answered by ILMU vision |

If ILMU cannot be reached, Tuah falls back to the offline brain and says so. Every ILMU
call is logged (counts only, no audio or text) and there is a daily cap
(`ILMU_DAILY_LIMIT`, default 300) so the credit cannot run out by accident. Usage is
shown on `/api/status`.

## Privacy and safety

- **A PIN for everyone.** Each family member signs in with their own PIN (4–6 digits,
  scrypt-hashed, chosen the first time). The server checks the signed-in person on every
  request, so changing the member id in a request does not work. Five wrong tries lock it
  for a minute. The session is a signed, httpOnly cookie: 30 days with "Ingat saya", or
  until the browser closes and after 10 idle minutes on a shared tablet. Parents can reset
  a forgotten PIN; only parents can add chores.
- **Server-only data.** The browser never talks to the database. Supabase row level
  security is on with no policies, and the public key is denied access to the `tuah` schema.
- **Photos are not stored.** A chore photo is checked and then dropped; only a short note is kept.
- **Keys stay out of git.** Real keys go only in `.env.local` and in Vercel (as Sensitive).

## Stack

Next.js 16 (App Router), React 19, TypeScript, Tailwind 4, zod, Supabase (Postgres),
Vercel (functions in `sin1`, next to the database), ILMU (OpenAI-compatible API).

## Run it locally

```bash
npm install
cp .env.example .env.local   # all values may stay empty
npm run dev                  # http://localhost:3000
```

With every value empty, TUAH uses the offline brain, browser speech and a local JSON
store in `.data/` (seeded with a sample family).

### Environment variables

| Name | What it is |
|---|---|
| `ILMU_API_KEY` | ILMU key. Empty = offline brain and browser speech |
| `ILMU_BASE_URL`, `ILMU_CHAT_MODEL`, `ILMU_ASR_MODEL`, `ILMU_TTS_MODEL`, `ILMU_TTS_VOICE` | ILMU endpoint and models (defaults in `.env.example`) |
| `ILMU_DAILY_LIMIT` | Max ILMU calls per day (Malaysia time). Default 300 |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Supabase project. Empty = local JSON store |
| `SUPABASE_SCHEMA` | `tuah` when sharing a Supabase project with another app |

### Database

Run [`supabase/schema.sql`](supabase/schema.sql) once in the Supabase SQL editor. It
creates everything in its own `tuah` schema. Then add `tuah` under
Settings → API → Exposed schemas and set `SUPABASE_SCHEMA=tuah`.

## Project layout

```
src/app/            screens (/, /rumah, /tugasan, /dapur, /cuaca, /alat) and API routes
src/lib/ai/         brain switch, offline brain, ILMU client, tools, usage log
src/lib/live.ts     MET Malaysia weather and JAKIM prayer times
src/lib/auth/pin.ts family sign-in (PIN per member)
supabase/schema.sql database
docs/PHASES.md      build plan and progress
docs/DEMO.md        2-minute demo script
```
