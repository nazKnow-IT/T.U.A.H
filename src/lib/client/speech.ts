"use client";

/**
 * Browser-side voice. With ILMU on, audio is recorded and sent to /api/tuah/listen and replies are
 * spoken by /api/tuah/speak. Without ILMU, the browser's own speech recognition and voice are used.
 */

export type Listener = { stop: () => void; result: Promise<string> };

type SR = {
  lang: string; interimResults: boolean; maxAlternatives: number; continuous: boolean;
  start(): void; stop(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

function recognitionCtor(): (new () => SR) | null {
  const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const canBrowserListen = () => typeof window !== "undefined" && recognitionCtor() !== null;
export const canRecord = () =>
  typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";

/** Browser speech recognition in Malay. Resolves with the transcript ("" if nothing heard). */
export function browserListen(): Listener {
  const Ctor = recognitionCtor();
  if (!Ctor) return { stop() {}, result: Promise.reject(new Error("no-recognition")) };
  const rec = new Ctor();
  rec.lang = "ms-MY";
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  rec.continuous = false;
  const result = new Promise<string>((resolve, reject) => {
    let text = "";
    rec.onresult = (e) => { text = Array.from(e.results).map((r) => r[0]?.transcript ?? "").join(" ").trim(); };
    rec.onerror = (e) => (e.error === "no-speech" || e.error === "aborted" ? resolve("") : reject(new Error(e.error)));
    rec.onend = () => resolve(text);
  });
  rec.start();
  return { stop: () => rec.stop(), result };
}

/** Record the microphone until stop(); resolves with the audio blob (webm/ogg/mp4). */
export async function recordAudio(): Promise<{ stop: () => void; result: Promise<Blob> }> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const type = ["audio/webm", "audio/ogg", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
  const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const result = new Promise<Blob>((resolve) => {
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      resolve(new Blob(chunks, { type: rec.mimeType || "audio/webm" }));
    };
  });
  rec.start();
  const timer = setTimeout(() => rec.state !== "inactive" && rec.stop(), 30_000);
  return { stop: () => { clearTimeout(timer); if (rec.state !== "inactive") rec.stop(); }, result };
}

let current: HTMLAudioElement | null = null;

/** Speak a reply. Tries ILMU TTS first when enabled, then the browser voice. Resolves when done. */
export async function speak(text: string, useIlmu: boolean, memberId = ""): Promise<void> {
  stopSpeaking();
  if (useIlmu) {
    try {
      const res = await fetch("/api/tuah/speak", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, memberId }),
      });
      if (res.ok) {
        const url = URL.createObjectURL(await res.blob());
        const audio = new Audio(url);
        current = audio;
        await new Promise<void>((resolve) => {
          audio.onended = audio.onerror = audio.onpause = () => resolve();
          audio.play().catch(() => resolve());
        });
        URL.revokeObjectURL(url);
        return;
      }
    } catch { /* fall through to the browser voice */ }
  }
  if (!("speechSynthesis" in window)) return;
  const u = new SpeechSynthesisUtterance(text);
  const voices = speechSynthesis.getVoices();
  const voice = voices.find((v) => v.lang.toLowerCase().startsWith("ms"))
    ?? voices.find((v) => v.lang.toLowerCase().startsWith("id"));
  if (voice) u.voice = voice;
  u.lang = voice?.lang ?? "ms-MY";
  u.rate = 1;
  await new Promise<void>((resolve) => {
    u.onend = u.onerror = () => resolve();
    speechSynthesis.speak(u);
  });
}

export function stopSpeaking() {
  current?.pause();
  current = null;
  if (typeof window !== "undefined" && "speechSynthesis" in window) speechSynthesis.cancel();
}
