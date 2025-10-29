// lib/tts.ts
export function speak(text: string, lang?: string) {
  return new Promise<void>((resolve) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return resolve();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang ?? (navigator.language || "en-US");
    u.onend = () => resolve();
    window.speechSynthesis.cancel(); // stop any ongoing speech
    window.speechSynthesis.speak(u);
  });
}

export function stopSpeaking() {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}
