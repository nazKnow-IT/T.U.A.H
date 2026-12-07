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

- **Sign in:** each person has their own PIN, so nobody uses someone else's account.
- **Taklimat pagi:** one tap and Tuah reads out the day: weather, prayer, your chores, events, what's running out.
- **Tuah (voice):** the signed-in person talks or types. Questions get a detailed JARVIS-style answer. Say
  *"Dah siap sapu lantai"*, *"Tambah gula dalam senarai"*, *"Bila waktu maghrib?"* and Tuah does it.
- **Rumah:** today at a glance: next prayer, weather, events, reminders.
- **Tugasan:** chores with points and a family leaderboard, photo proof, chores that repeat.
- **Dapur:** pantry stock with low/expiry flags, shared shopping list, recipe ideas from what is in stock.
  Snap a shop receipt and ILMU reads it: the pantry goes up, bought items leave the list, and the
  total goes into this month's spending (by shop, against last month). 24 recipes with cooking videos.
- **Cuaca:** official MET Malaysia forecast and warnings, JAKIM e-Solat prayer times (today and
  the week ahead), for the family's own district. Anyone can change the location, by screen or voice.
- **Alat:** appliances with warranty and service due dates.

## How it solves it

| Problem | TUAH's answer |
|---|---|
| Chores forgotten / not fair | Assigned chores, points, leaderboard; kids prove it with a photo |
| Things run out | Pantry flags low stock and expiry; one tap adds them to the shared list |
| Info in many apps | One screen + one voice for prayer, weather, events, reminders |
| Appliance upkeep | Service and warranty reminders |
| Assistants don't speak Malay | Built in Malay first, Malaysian data (JAKIM, MET Malaysia) |
| Kids using each other's account | A PIN for every member, checked by the server on every request |
| Kids changing things | Only parents can add chores and reset PINs |
| Where the money goes | Receipt totals become monthly spending, by shop |

## How it works (tech)

- **Next.js 16 + React 19 + TypeScript + Tailwind**, hosted on **Vercel** (Singapore).
- **Supabase** (Postgres) for the family's data. Only the server can read it.
- **Two brains, one app:**
  - **ILMU (live now):** chat with tools (`ilmu-mini-v3.3`), listening (`ilmu-asr-v4.2`),
    speaking (`ilmu-tts-v2.1`) and photo checks (`ilmu-vision-v1.3`). Tested: chat 1–3 s,
    speech 1.4 s, listening word-perfect in 0.8 s, photo check 0.9 s.
  - **No key or ILMU down:** an offline Malay brain plus the browser's own voice, so Tuah keeps working.
- Clear commands ("dah beli", "dah siap", "kami tinggal di …") go through an exact parser, so
  Tuah never says something is done when it isn't.
- 26 "tools" (add chore, mark bought, weather, prayer, recipes, set location…), used by voice,
  text and buttons alike.
- A daily limit on ILMU calls, so the RM 20 credit can't run out.

## Where we are

- [x] Phases 0–3: app built, all 6 screens, live on Vercel with Supabase
- [x] Phase 4: ILMU switched on and tested (chat, listening, speaking, photo check), usage log
      and daily limit
- [x] Prayer times for the week ahead; family location for all 168 MET districts
- [x] README, screenshots, demo script
- [ ] Test voice on real phones (Android Chrome, iPhone Safari)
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
