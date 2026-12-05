# TUAH: team summary

For the team. ILMUcode: Jom Bina, build week 1–7 Dec 2026. **Submission: Mon 7 Dec, 11 PM.**

- Live app: https://tuah-five.vercel.app (open on a phone)
- Repo: https://github.com/nazKnow-IT/T.U.A.H
- Build plan and progress: [`docs/PHASES.md`](PHASES.md) · Demo script: [`docs/DEMO.md`](DEMO.md)

## The problem

Running a Malaysian household is a lot of small things that live in one person's head,
usually Mak's:

- **Chores** get forgotten or argued about ("Siapa patut sapu lantai?"), and nobody keeps track
  of who actually did them.
- **The kitchen**: things run out or expire in the fridge, and the shopping list is on
  WhatsApp, on paper, or nowhere.
- **Daily info** is scattered over many apps: prayer times in one, weather and flood
  warnings in another, school events in a group chat.
- **Appliances**: nobody remembers when the aircond was last serviced or when the warranty ends.
- Most assistants (Siri, Google, Alexa) don't really understand **Bahasa Melayu**, don't know
  Malaysian things like JAKIM prayer zones or MET Malaysia warnings, and are built for one
  person, not a whole family.

## What we built

**TUAH**: one voice assistant for the whole family, in Malay. Press the orb and talk.

- **Tuah (voice):** pick who is talking (Mak, Ayah, Kakak, Adik, Tok). Say
  *"Dah siap sapu lantai"*, *"Tambah gula dalam senarai"*, *"Bila waktu maghrib?"* and Tuah does it.
- **Rumah:** today at a glance: next prayer, weather, events, reminders.
- **Tugasan:** chores with points and a family leaderboard, photo proof, chores that repeat.
- **Dapur:** pantry stock with low/expiry flags, shared shopping list, recipe ideas from what is in stock.
- **Cuaca:** official MET Malaysia forecast and warnings, JAKIM e-Solat prayer times.
- **Alat:** appliances with warranty and service due dates.

## How it solves it

| Problem | TUAH's answer |
|---|---|
| Chores forgotten / not fair | Assigned chores, points, leaderboard; kids prove it with a photo |
| Things run out | Pantry flags low stock and expiry; one tap adds them to the shared list |
| Info in many apps | One screen + one voice for prayer, weather, events, reminders |
| Appliance upkeep | Service and warranty reminders |
| Assistants don't speak Malay | Built in Malay first, Malaysian data (JAKIM, MET Malaysia) |
| Kids changing things | Parent PIN: only parents can add chores and change family data |

## How it works (tech)

- **Next.js 16 + React 19 + TypeScript + Tailwind**, hosted on **Vercel** (Singapore).
- **Supabase** (Postgres) for the family's data. Only the server can read it.
- **Two brains, one app:**
  - **No API key:** an offline Malay brain plus the browser's own voice. It works today.
  - **With the ILMU key:** ILMU handles chat (`ilmu-mini`), listening (`ilmu-asr`),
    speaking (`ilmu-tts`) and checking photos. No code change.
- 24 "tools" (add chore, mark bought, weather, prayer, recipes…), used by voice, text
  and buttons alike.
- A daily limit on ILMU calls, so the RM 20 credit can't run out.

## Where we are

- [x] Phases 0–3: app built, all 6 screens, live on Vercel with Supabase
- [x] Phase 4 prep: ILMU usage log and daily limit (waiting for the ILMU key)
- [x] README, screenshots, demo script
- [ ] Add the ILMU key (`.env.local` + Vercel), then test voice with ILMU
- [ ] Real family uses Tuah for a day (proof for judges)
- [ ] Record the 2-minute demo (`docs/DEMO.md`)
- [ ] Submit: live link + repo + video + proof, before **7 Dec 11 PM**

## Getting started on the code

```bash
git clone https://github.com/nazKnow-IT/T.U.A.H.git
cd T.U.A.H
npm install
cp .env.example .env.local   # leave values empty to run fully offline
npm run dev                  # http://localhost:3000
```

Keys (ILMU, Supabase) are **never** committed or sent in chat. Ask for them privately and
put them only in `.env.local`.
