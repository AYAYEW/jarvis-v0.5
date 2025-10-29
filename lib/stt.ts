// lib/stt.ts
export type STTOptions = {
  lang?: string;
  interimResults?: boolean;
  onResult?: (partial: string, isFinal: boolean) => void;
  onError?: (message: string) => void;
};

export function createSTT(opts: STTOptions) {
  let recognition: any | null = null;
  let listening = false;

  const SR =
    typeof window !== "undefined" &&
    ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
  const isSupported = !!SR;

  function start() {
    if (!isSupported || listening) return;

    recognition = new (SR as any)();
    recognition.lang = opts.lang ?? (navigator.language || "en-US");
    recognition.interimResults = opts.interimResults ?? true;
    recognition.continuous = false;            // one utterance per press
    recognition.maxAlternatives = 1;

    recognition.onstart = () => { listening = true; };

    recognition.onresult = (event: any) => {
      let text = "";
      let isFinal = false;
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        text += res[0].transcript;
        if (res.isFinal) isFinal = true;
      }
      if (text) opts.onResult?.(text.trim(), isFinal);
    };

    recognition.onerror = (e: any) => {
      const err = e?.error as string | undefined;
      // Ignore benign cases
      if (err === "aborted" || err === "no-speech") return;

      if (err === "audio-capture") {
        listening = false;
        opts.onError?.("No microphone detected. Pick an input device in Chrome/Windows.");
        return;
      }
      if (err === "not-allowed" || err === "service-not-allowed") {
        listening = false;
        opts.onError?.("Mic permission blocked. Click the padlock icon → Allow microphone.");
        return;
      }
      listening = false;
      opts.onError?.(err || "speech_recognition_error");
    };

    recognition.onend = () => {
      listening = false;
      recognition = null; // drop stale instance
    };

    try { recognition.start(); } catch {
      listening = false;
    }
  }

  function stop() {
    if (!recognition) return;
    try { recognition.stop(); } catch {}
    recognition = null;
    listening = false;
  }

  return {
    start,
    stop,
    get listening() { return listening; },
    isSupported
  };
}
