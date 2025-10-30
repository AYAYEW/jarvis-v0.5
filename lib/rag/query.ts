// lib/rag/query.ts
import { embed } from "./embed";
import { similaritySearch } from "./db";
import { routeQuery } from "./router";

type Citation = { source: string; text: string };
export type RAGResult = { answer: string; citations: Citation[] };

/** Pick a working Ollama model (prefer dolphin-llama3, else any llama3). */
async function pickOllamaModel(): Promise<string | null> {
  try {
    const r = await fetch("http://localhost:11434/api/tags");
    if (!r.ok) {
      console.error("OLLAMA /api/tags HTTP", r.status);
      return null;
    }
    const json: any = await r.json(); // {models:[{name: "xxx"}]}
    const names: string[] = (json?.models ?? [])
      .map((m: any) => String(m?.name || ""))
      .filter(Boolean);

    const dolphin = names.find(n => /^dolphin-llama3/i.test(n));
    if (dolphin) return dolphin;

    const llama3 = names.find(n => /llama3/i.test(n));
    return llama3 ?? null;
  } catch (e) {
    console.error("OLLAMA /api/tags error:", e);
    return null;
  }
}

/** Call Ollama generate with stream=false; return the text response or "" */
async function generateWithLLM(prompt: string): Promise<string> {
  const model = await pickOllamaModel();
  if (!model) {
    console.error("No Ollama model found.");
    return "";
  }

  try {
    const resp = await fetch("http://localhost:11434/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        prompt,
        stream: false,
        options: { temperature: 0.7, top_p: 0.9 }
      }),
    });

    if (!resp.ok) {
      console.error("OLLAMA HTTP ERROR:", resp.status);
      return "";
    }

    const json: any = await resp.json();
    const text = typeof json?.response === "string" ? json.response.trim() : "";
    return text;
  } catch (err) {
    console.error("OLLAMA FETCH ERROR:", err);
    return "";
  }
}

export async function ragQuery(userQuery: string, topK = 6): Promise<RAGResult> {
  // 1) route + embed query
  const route = routeQuery(userQuery);
  const qVec = await embed(userQuery);

  // 2) retrieve similar chunks (normalize to array)
  const rawHitsAny: any = await similaritySearch(qVec, topK * 3);
  const rawHits: any[] = Array.isArray(rawHitsAny) ? rawHitsAny : [];
  const hits = route.prefer.length
    ? rawHits.filter(h => route.prefer.includes(h.source)).slice(0, topK)
    : rawHits.slice(0, topK);

  // 3) build prompt
  const context = hits
    .map((h, i) => `[#${i + 1}] Source: ${h.source}\n${h.text}`)
    .join("\n\n");

  const system = [
    "You are Jarvis: concise, direct, friendly.",
    "Answer ONLY using the provided context.",
    `If info is missing, say: "I don't have this in my knowledge base yet. Want me to learn it?"`,
    "End with citations like [#1,#3]. No web suggestions."
  ].join(" ");

  const prompt = `${system}\n\nUser: ${userQuery}\n\nContext:\n${context}\n\nFinal answer:`;

  // 4) ask the model
  let answer = "";
  try {
    answer = await generateWithLLM(prompt);
  } catch (e) {
    console.error("GEN ERROR:", e);
    answer = "";
  }

  // 5) fallback so we never return empty
  if (!answer || !answer.trim()) {
    if (hits.length === 0) {
      answer = `I don't have this in my knowledge base yet. Want me to learn it?`;
    } else {
      const bullets = hits.slice(0, 3).map((h, i) =>
        `- from [#${i + 1}] ${String(h.text || "").slice(0, 160).replace(/\s+/g, " ")}…`
      );
      answer = `Here’s what I have:\n${bullets.join("\n")}\n\n[${hits.map((_, i) => `#${i + 1}`).join(",")}]`;
    }
  }

  return {
    answer,
    citations: hits.map((h) => ({ source: String(h.source || ""), text: String(h.text || "") })),
  };
}
