// app/api/brain/chat/route.ts
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const origin = new URL(req.url).origin;

  // 1) read message
  const payload: any = await req.json().catch(() => ({}));
  const userText = String(payload.text ?? payload.message ?? "").trim();
  console.log("CHAT_ROUTE HIT:", { userText });
  if (!userText) {
    return NextResponse.json({
      reply: "Say something and I’ll help 🙂",
      citations: [],
    });
  }

  // 2) explicit memory save: “remember/save/note …”
  try {
    const mem = userText.match(/\b(remember|remeber|remind|save|note)\b(.*)$/i);
    if (mem) {
      const fact = (mem[2] || "").trim().replace(/^[,:;.\-\s]+/, "");
      if (!fact) {
        return NextResponse.json({ reply: "What should I remember?", citations: [] });
      }

      const r = await fetch(new URL("/api/rag/memory/add", origin), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: fact }),
      });

      if (!r.ok) {
        const err = await r.text().catch(() => "");
        console.error("MEMORY ADD FAILED:", r.status, err);
        return NextResponse.json({ reply: "Memory save failed.", citations: [] }, { status: 500 });
      }

      const saved = await r.text().catch(() => "");
      console.log("MEMORY ADD RESP:", r.status, saved);
      return NextResponse.json({ reply: "Got it — saved to memory.", citations: [] });
    }
  } catch (err) {
    console.error("MEMORY_SAVE_ERROR:", (err as any)?.message || err);
  }

  // 3) auto-learn simple preferences (no need to say “remember”)
  try {
    const lower = userText.toLowerCase();
    const saidRemember = /\b(remember|remeber|remind|save|note)\b/.test(lower);
    const m = lower.match(/\bi\s+(like|love|prefer|hate)\s+(.{2,120})$/i);
    if (!saidRemember && m) {
      const verb = m[1];
      const thing = m[2].replace(/^[,.:;-]\s*/, "").trim();
      if (thing) {
        await fetch(new URL("/api/rag/memory/add", origin), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: `user ${verb} ${thing}` }),
        }).catch(() => {});
      }
    }
  } catch { /* non-fatal */ }

  // 4) MEMORY RECALL SHORTCUTS — answer from memory
  try {
    const lower = userText.toLowerCase();

    // 4a) questions about user's preferences / prior facts
    if (
      /\bwhat (do|did) i (like|love|prefer|hate)\b/.test(lower) ||
      /\bwhat have i told you\b/.test(lower) ||
      /\bmy (preferences|likes)\b/.test(lower)
    ) {
      const r = await fetch(new URL("/api/rag/memory/query", origin), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ q: userText, topK: 8 }),
        cache: "no-store",
      });
      const ct = r.headers.get("content-type") || "";
      const raw = await r.text();
      console.log("MEMORY QUERY HTTP:", r.status, ct);
      console.log("MEMORY QUERY BODY:", raw.slice(0, 300));

      if (ct.includes("application/json")) {
        const data = JSON.parse(raw);
        const reply =
          typeof data?.answer === "string" ? data.answer : "I couldn’t read your memory yet.";
        const citations = Array.isArray(data?.citations) ? data.citations : [];
        return NextResponse.json({ reply, citations });
      }
      return NextResponse.json({ reply: "Memory query failed.", citations: [] });
    }

    // 4b) “what is in your memory / show memory”
    if (/\b(what('| i)s|show) (in|your) memory\b/.test(lower)) {
      const r = await fetch(new URL("/api/rag/memory/list", origin), { cache: "no-store" });
      const data: any = await r.json().catch(() => ({}));
      const items: string[] = Array.isArray(data?.samples)
        ? data.samples.map((s: any, i: number) => `[#${i + 1}] ${String(s?.text ?? "").slice(0, 160)}`)
        : [];
      const reply = items.length
        ? `Here are recent memory items:\n${items.join("\n")}`
        : "Memory is empty right now.";
      return NextResponse.json({ reply, citations: [] });
    }
  } catch (err) {
    console.error("MEMORY RECALL ERROR:", (err as any)?.message || err);
    // fall through to RAG
  }

  // 5) otherwise: regular RAG query (knowledge + LLM)
  let reply = "Sorry, no answer.";
  let citations: any[] = [];

  try {
    const r = await fetch(new URL("/api/rag/query", origin), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: userText, topK: 6 }),
      cache: "no-store",
    });

    const ct = r.headers.get("content-type") || "";
    const raw = await r.text();
    console.log("RAG HTTP:", r.status, ct);
    console.log("RAG BODY:", raw.slice(0, 300));

    if (ct.includes("application/json")) {
      const data = JSON.parse(raw);
      reply = String(data?.answer ?? reply);
      citations = Array.isArray(data?.citations) ? data.citations : [];
    } else {
      reply = "I hit a snag while thinking. Ask again?";
    }
  } catch (err) {
    console.error("RAG fetch error:", err);
    reply = "I hit a snag while thinking. Ask again?";
  }

  console.log("FINAL REPLY:", reply);
  return NextResponse.json({ reply, citations });
}
