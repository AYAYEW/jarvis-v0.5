// app/api/brain/chat/route.ts
import { NextRequest, NextResponse } from "next/server";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const origin = new URL(req.url).origin;

  // accept either { text } or { message }
  const payload = await req.json().catch(() => ({} as any));
  const userText = String(payload.text ?? payload.message ?? "").trim();

  console.log("CHAT_ROUTE HIT:", { userText });

  if (!userText) {
    return NextResponse.json({ reply: "Say something and I’ll help 🙂", citations: [] });
  }

  // --- MEMORY: match remember/save/note ANYWHERE in the message ---
  const mem = userText.match(/\b(remember|save|note)\b(.*)$/i);
  if (mem) {
    let fact = (mem[2] || "").trim();
    fact = fact.replace(/^that\b\s*/i, "").replace(/^[,:-]\s*/, "");
    if (!fact) return NextResponse.json({ reply: "What should I remember?" });

    const r = await fetch(new URL("/api/rag/memory/add", origin), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: fact }),
    });

    if (!r.ok) {
      const err = await r.text();
      console.error("MEMORY ADD FAILED:", r.status, err);
      return NextResponse.json({ reply: "Memory save failed." }, { status: 500 });
    }
    const saved = await r.text();
    console.log("MEMORY ADD RESP:", r.status, saved);
    return NextResponse.json({ reply: "Got it — saved to memory." });
  }

  // --- RAG query (strict JSON plumbing + logs) ---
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
  let data: any;
  try { data = JSON.parse(raw); } catch (e) { console.error("JSON parse error:", e); data = null; }
  reply = data && typeof data.answer === "string" ? data.answer : "(no answer field from RAG)";
  citations = Array.isArray(data?.citations) ? data.citations : [];
} else {
  reply = "I hit a snag while thinking. Ask again?";
}
console.log("FINAL REPLY:", reply);


  } catch (err) {
    console.error("RAG fetch error:", err);
    reply = "I hit a snag while thinking. Ask again?";
  }

  return NextResponse.json({ reply, citations });
}
