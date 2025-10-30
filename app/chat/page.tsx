"use client";
import { useEffect, useRef, useState } from "react";

type Msg = { role: "user" | "assistant"; text: string; sources?: string[] };

export default function ChatPage() {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [loading, setLoading] = useState(false);

  // --- Voice (Web Speech) ---
  const recRef = useRef<SpeechRecognition | null>(null);
  const [listening, setListening] = useState(false);

  useEffect(() => {
    const SR: any = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SR) {
      const r = new SR();
      r.lang = "en-US";
      r.interimResults = false;
      r.maxAlternatives = 1;
      r.onresult = (e: SpeechRecognitionEvent) => {
        const heard = e.results[0][0].transcript;
        setInput((prev) => (prev ? prev + " " + heard : heard));
      };
      r.onend = () => setListening(false);
      recRef.current = r as SpeechRecognition;
    }
  }, []);

  function tts(text: string) {
    try {
      const u = new SpeechSynthesisUtterance(text);
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    } catch {}
  }

  async function send(text?: string) {
    const msg = (text ?? input).trim();
    if (!msg) return;

    // show user message immediately
    setInput("");
    setMessages((m) => [...m, { role: "user", text: msg }]);
    setLoading(true);

    try {
      const res = await fetch("/api/brain/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // IMPORTANT: backend expects { text }, not { message }
        body: JSON.stringify({ text: msg }),
      });

      // Try to parse JSON safely
      let data: any = {};
      try {
        data = await res.json();
      } catch {
        data = {};
      }

      // Prefer .reply (your API), but gracefully fall back to .answer/.draftAnswer
      const answer: string =
        (typeof data?.reply === "string" && data.reply) ||
        (typeof data?.answer === "string" && data.answer) ||
        (typeof data?.draftAnswer === "string" && data.draftAnswer) ||
        "Sorry, no answer.";

      // Normalize sources/citations if present
      const sources: string[] =
        Array.isArray(data?.sources)
          ? data.sources
          : Array.isArray(data?.citations)
          ? data.citations.map((c: any) => String(c?.source ?? "")).filter(Boolean)
          : [];

      setMessages((m) => [...m, { role: "assistant", text: answer, sources }]);
      tts(answer);
    } catch (e: any) {
      console.error("Chat fetch error:", e);
      setMessages((m) => [...m, { role: "assistant", text: "Error talking to brain API." }]);
    } finally {
      setLoading(false);
    }
  }

  function handleListen() {
    if (!recRef.current) {
      alert("SpeechRecognition not supported in this browser.");
      return;
    }
    if (listening) {
      recRef.current.stop();
      setListening(false);
    } else {
      recRef.current.start();
      setListening(true);
    }
  }

  return (
    <main className="min-h-screen bg-black text-zinc-100 p-6">
      <div className="max-w-2xl mx-auto space-y-4">
        <h1 className="text-2xl font-bold">Jarvis v1 — Chat</h1>

        <div className="space-y-3 border border-zinc-800 rounded-xl p-4">
          {messages.length === 0 && (
            <p className="text-zinc-400">Ask anything. I’ll use your notes + local LLM.</p>
          )}
          {messages.map((m, i) => (
            <div key={i} className={m.role === "user" ? "text-blue-300" : "text-emerald-300"}>
              <div className="whitespace-pre-wrap">{m.text}</div>
              {m.sources?.length ? (
                <div className="text-xs text-zinc-500 mt-1">sources: {m.sources.join(", ")}</div>
              ) : null}
            </div>
          ))}
          {loading && <div className="text-zinc-400">Thinking…</div>}
        </div>

        <div className="flex gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && send()}
            className="flex-1 px-3 py-2 bg-zinc-900 border border-zinc-800 rounded-lg outline-none"
            placeholder="Type or use the mic…"
          />
          <button
            onClick={() => send()}
            className="px-3 py-2 bg-blue-600 rounded-lg disabled:opacity-50"
            disabled={loading}
          >
            Send
          </button>
          <button
            onClick={handleListen}
            className={`px-3 py-2 rounded-lg ${listening ? "bg-red-600" : "bg-zinc-700"}`}
            title="Toggle microphone"
          >
            {listening ? "Stop" : "Mic"}
          </button>
        </div>
      </div>
    </main>
  );
}
