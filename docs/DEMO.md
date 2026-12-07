# TUAH: demo video plan (2 minutes)

The official rules (hackathon.ilmu.ai/competitions/2) ask for **a 2-minute demo video**. The
shot list below runs to 2:05, so cut the scene marked *(cut first)* to finish under 2:00.
Submissions are due **8 Dec, 12 PM (Malaysia time)**; commits must be made between 1 and 7 Dec.

**The story:** one Malaysian family morning. The kitchen runs out of things, nobody remembers
whose turn it is to sweep, the kids argue about points. TUAH sorts it out, in Malay, with ILMU.
Judges should see three things: a real problem, ILMU doing the work (listen, think, speak, see),
and a real family using it.

## How to record

- **Phone, upright, at https://tuah-five.vercel.app.** Android: Quick Settings → Screen recorder,
  "Record audio: media and microphone". iPhone: Control Centre → Screen Recording, long-press →
  Microphone on. Turn on Do Not Disturb.
- **Sound on**, so the ILMU voice is in the recording. Volume at about 70%, quiet room.
- **Record scene by scene** (one short clip per row below), not one long take. Retake any
  scene that goes wrong.
- **Two short real-life clips** (another phone filming the person): someone holding the phone
  and talking to Tuah, and a hand snapping a receipt. 3–5 s each. Ask everyone shown first.
- **Edit in CapCut** (free): put the clips in order, add Malay captions with English
  subtitles, and a small "Dikuasakan ILMU" label when ILMU does something (model names below).
  Quiet background music, lower than the voices.
- **Upload** to YouTube as *Unlisted*, or Google Drive with "Anyone with the link". Open the
  link in a private window to check it plays without signing in.

## Before recording (once)

- Every family member opens the app and sets their **own PIN** (Mak done; Ayah, Kakak, Adik, Tok).
- **Cuaca → Lokasi keluarga**: set your real district.
- Make sure Kakak has 2 chores, one needing a photo ("Lipat kain"), and add 1 real event today.
- Scan one real receipt before filming, so **Belanja bulan ini** already shows a number.
- Check the Tuah screen badge says **Otak: ILMU** and **Suara on**.
- Have ready: folded clothes (real photo), an unrelated photo (screenshot), a few real ingredients
  on the table (e.g. ayam, santan, cili), and a second real receipt.

## Shot list

| Time | Scene | Do and say (in Malay) | ILMU label |
|---|---|---|---|
| 0:00–0:10 | **Problem** (real-life clip) | Quick cuts: empty egg tray, a chore chart nobody follows. Voice-over: *"Setiap pagi: siapa sapu lantai? Telur habis lagi? Belanja dapur ke mana?"* | |
| 0:10–0:18 | **Splash + sign in** | Open the app: the TUAH intro. *"Siapa anda?"* Tap **Kakak**, enter the PIN. *"Setiap orang ada PIN sendiri. Adik tak boleh guna akaun Kakak."* | |
| 0:18–0:38 | **Taklimat pagi** | Tap **Taklimat pagi**. Let Tuah speak (trim in editing): weather, prayer, chores, events, what is running out. | ilmu-mini-v3.3 + ilmu-tts-v2.1 |
| 0:38–0:55 | **Chores + photo proof** | Tap the orb and say *"Dah siap sapu lantai."* Points go up. Tugasan → camera on "Lipat kain": the screenshot is **rejected**, the real photo is **accepted**. *"ILMU Vision semak bukti. Tak boleh tipu."* | ilmu-asr-v4.2, ilmu-vision-v1.3 |
| 0:55–1:15 | **Photo → what to cook** | Tuah screen → camera button → photograph the ingredients on the table: *"Boleh masak apa dengan ni?"* Tuah answers. Then Dapur → **Nak masak apa?**: tap **Ayam**, open a dish: ✓/✗ per ingredient, **+ senarai** for what is missing, the Khairul Aming / Che Sayang video links. | ilmu-vision-v1.3 |
| 1:15–1:35 | **Receipt → stock + spending** | Real-life clip of snapping the receipt, then **Imbas resit**: items and total read, tap **Kemas kini stok**: stock goes up, items leave the list, **Belanja bulan ini** goes up. Ask *"Berapa belanja dapur bulan ni?"* | ilmu-vision-v1.3 |
| 1:35–1:45 | **JARVIS answer** *(cut first)* | Ask *"Cuaca esok macam mana?"*: the Analisis card with the source "MET Malaysia". *"Data rasmi MET dan JAKIM, ikut daerah kita."* | ilmu-mini-v3.3 |
| 1:45–1:55 | **Real family** | 3 quick clips: Mak/Ayah, Tok or Adik talking to Tuah; the leaderboard after a real day. | |
| 1:55–2:05 | **Close** | Tuah orb. *"Kalau ILMU tak dapat dihubungi, Tuah tetap berfungsi. TUAH: pembantu suara untuk keluarga Malaysia."* Show the link: tuah-five.vercel.app | |

## Proof to attach with the submission

The form asks for four things: the live link, the GitHub repo, the 2-minute video, and **one line
on who it is for, plus proof they used it** (a screenshot, a quote or a photo).

- Live link: https://tuah-five.vercel.app
- Code: https://github.com/nazKnow-IT/T.U.A.H (public)
- Who it is for: our own family (Mak, Ayah, Kakak, Adik, Tok), with a short quote from one of them.
- Screenshot of https://tuah-five.vercel.app/api/status after real use (ILMU call counts per
  model; it never shows what was said).
- Screenshot of the leaderboard (Tugasan) and **Belanja bulan ini** with real data.

## If something goes wrong while recording

- Voice misses the words: type the same sentence in the box. It goes to the same brain.
- ILMU slow or down: the answer still comes from the offline brain. Retake the scene later.
- A photo is wrongly rejected: retake it closer and brighter.
- The splash does not show: it plays once per visit; close the tab and open the link again.
- Stuck on someone else's account: tap **Log keluar**.
