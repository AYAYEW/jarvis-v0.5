'use client';

import { useEffect, useMemo, useRef, useState } from "react";
import { createSTT } from "@/lib/stt";
import { speak, stopSpeaking } from "@/lib/tts";

type Message = { role: "user" | "assistant"; content: string };

const MEM_KEY = "jarvis_v0_facts";

export default function Home() {
  const [listening, setListening] = useState(false);
  const [partial, setPartial] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [facts, setFacts] = useState<string[]>([]);
  const lang = useMemo(() => (typeof navigator !== "undefined" ? navigator.language : "en-US"), []);
  const sttRef = useRef<ReturnType<typeof createSTT> | null>(null);

  // Load/save memory (localStorage for v0)
  useEffect(() => {
    try {
      const stored = localStorage.getItem(MEM_KEY);
      if (stored) setFacts(JSON.parse(stored));
    } catch {}
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(MEM_KEY, JSON.stringify(facts));
    } catch {}
  }, [facts]);

  // Init STT instance once
  useEffect(() => {
    if (typeof window === "undefined") return;
    sttRef.current = createSTT({
      lang,
      interimResults: true,
      onResult: (text, isFinal) => {
        setPartial(text);
        if (isFinal && text) {
          handleFinalTranscript(text);
        }
      },
      onError: (msg) => {
        setListening(false);
        setPartial("");
        pushAssistant(`Mic error: ${msg}. Check browser permissions.`);
      }
    });
    // Cleanup
    return () => {
      sttRef.current?.stop();
      stopSpeaking();
    };
  }, [lang]);

  useEffect(() => {
  const down = (e: KeyboardEvent) => {
    if (e.code === "Space" && !listening) { e.preventDefault(); toggleMic(); }
  };
  const up = (e: KeyboardEvent) => {
    if (e.code === "Space" && listening) { e.preventDefault(); toggleMic(); }
  };
  window.addEventListener("keydown", down);
  window.addEventListener("keyup", up);
  return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
}, [listening]);


  function pushUser(text: string) {
    setMessages((m) => [...m, { role: "user", content: text }]);
  }
  function pushAssistant(text: string) {
    setMessages((m) => [...m, { role: "assistant", content: text }]);
  }

 async function handleFinalTranscript(text: string) {
  // stop listening so TTS can't feed back into STT
  sttRef.current?.stop();
  setListening(false);
  setPartial("");

  // tidy up the user's text
  const neat = text.trim().replace(/\s+/g, " ");
  pushUser(neat);

  try {
    // (2) pull the freshest facts directly from storage to avoid state lag
    const freshFacts: string[] = (() => {
      try {
        return JSON.parse(localStorage.getItem(MEM_KEY) || "[]");
      } catch {
        return facts; // fallback to state if parsing fails
      }
    })();

    const res = await fetch("/api/brain", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: neat,
        facts: freshFacts,                // ← use freshest facts
        history: messages.slice(-6),      // small recent context
      }),
    });

    const data = await res.json();
    const reply: string = data.reply ?? "Okay.";
    pushAssistant(reply);

    // (3) apply memory changes BEFORE speaking, so next turn sees them
    const memDelta = data.memDelta as { addFacts?: string[]; removeFacts?: string[] } | undefined;
    if (memDelta?.addFacts?.length) {
      setFacts((f) => Array.from(new Set([...f, ...memDelta.addFacts!])));
    }
    if (memDelta?.removeFacts?.length) {
      setFacts((f) => f.filter((x) => !memDelta.removeFacts!.includes(x)));
    }

    // speak after state updates
    await speak(reply, lang);
  } catch {
    pushAssistant("Network error talking to my tiny brain. Try again.");
  }
}


const micGuard = useRef(false);

function toggleMic() {
  if (micGuard.current) return;          // debounce rapid toggles
  micGuard.current = true;
  setTimeout(() => (micGuard.current = false), 350);

  const stt = sttRef.current;
  if (!stt || !stt.isSupported) {
    pushAssistant("Speech recognition not supported in this browser.");
    return;
  }
  if (!listening) {
    stopSpeaking();       // avoid TTS → mic feedback
    stt.start();
    setListening(true);
  } else {
    stt.stop();
    setListening(false);
  }
}


  function forgetLast() {
    setFacts((f) => f.slice(0, -1));
  }
  function clearMemory() {
    setFacts([]);
  }

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col items-center p-6">
      <div className="w-full max-w-2xl">
        <header className="flex items-center justify-between mb-4">
          <h1 className="text-2xl font-semibold tracking-tight">Jarvis v0</h1>
          <button
            onClick={toggleMic}
            className={`px-5 py-2 rounded-2xl text-sm font-medium shadow ${listening ? "bg-red-500" : "bg-emerald-600"} hover:opacity-90`}
            aria-pressed={listening}
          >
            {listening ? "Stop" : "Push to talk"}
          </button>
        </header>

        {/* Live transcript */}
        <div className="mb-3 min-h-[2.25rem] text-zinc-300">
          {listening ? <span className="animate-pulse">🎤 {partial || "Listening..."}</span> : null}
        </div>

        {/* Chat bubbles */}
        <div className="space-y-3">
          {messages.map((m, i) => (
            <div key={i} className={`w-fit max-w-[85%] px-4 py-3 rounded-2xl shadow ${m.role === "user" ? "bg-zinc-800 ml-auto" : "bg-zinc-900"}`}>
              <p className="whitespace-pre-wrap text-sm leading-6">{m.content}</p>
            </div>
          ))}
        </div>

        {/* Memory panel */}
        <section className="mt-6 border border-zinc-800 rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-medium text-zinc-200">Memory</h2>
            <div className="space-x-2">
              <button onClick={forgetLast} className="px-3 py-1 rounded-xl bg-zinc-800 text-xs">Forget last</button>
              <button onClick={clearMemory} className="px-3 py-1 rounded-xl bg-zinc-800 text-xs">Clear</button>
            </div>
          </div>
          {facts.length === 0 ? (
            <p className="text-zinc-400 text-sm mt-2">No facts yet. Say: <code className="bg-zinc-800 px-1 py-0.5 rounded">remember that I like tea</code></p>
          ) : (
            <ul className="mt-2 list-disc list-inside text-sm text-zinc-300">
              {facts.map((f, i) => <li key={i}>{f}</li>)}
            </ul>
          )}
        </section>

        <footer className="mt-8 text-xs text-zinc-500">
          v0: No external tools. Local STT/TTS, rule-based brain, localStorage memory.
        </footer>
      </div>
    </main>
  );
  
}
