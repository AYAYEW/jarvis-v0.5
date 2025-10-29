// app/api/brain/chat/route.ts
import { NextResponse } from "next/server";
import { search } from "@/lib/rag/store";

const SYSTEM = `You are Jarvis v1. Answer concisely using the provided context.
If the context is insufficient, say so. Cite sources like (source: <filename>).`;

function buildPrompt(user: string, ctxs: {text: string; meta: any}[]) {
  const ctx = ctxs.map((c, i) => `# Doc ${i+1} (${c.meta?.source || "unknown"})\n${c.text}`).join("\n\n");
  return `${SYSTEM}\n\n# Context\n${ctx}\n\n# Question\n${user}\n\n# Answer`;
}

async function ollamaGenerate(prompt: string) {
  const host = process.env.OLLAMA_HOST || "http://127.0.0.1:11434";
  const model = process.env.OLLAMA_MODEL || "llama3.1:8b";
  const res = await fetch(`${host}/api/generate`, {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify({ model, prompt, stream: false }),
  });
  if (!res.ok) throw new Error(`Ollama ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return data.response as string;
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const msg = (body?.message || "").toString().trim();
  if (!msg) return NextResponse.json({ error: "message is required" }, { status: 400 });

  const hits = await search(msg, 4);
  const ctxs = hits.map(h => ({ text: h.text, meta: h.meta }));
  const prompt = buildPrompt(msg, ctxs);

  try {
    const answer = await ollamaGenerate(prompt);
    const sources = Array.from(new Set(hits.map(h => h.meta?.source).filter(Boolean)));
    return NextResponse.json({ ok: true, answer, sources });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 500 });
  }
}
