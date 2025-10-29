// app/api/brain/route.ts
import { NextResponse } from "next/server";
import { think } from "@/lib/brain";

type Msg = { role: "user" | "assistant"; content: string };
type Body = { text: string; facts?: string[]; history?: Msg[] };

export async function POST(req: Request) {
  const { text, facts = [], history = [] } = (await req.json()) as Body;
  const lower = (text || "").toLowerCase().trim();

  // Fast paths for memory commands (keep v0 snappy)
  const mRemember = lower.match(/^remember that (?:i |)(.+)$/);
  const mForget = lower.match(/^forget (?:that |)(.+)$/);
  const mClear = /^(clear|wipe) (memory|mem|facts)$/.test(lower);
  const mWhatRemember =/^(what(?:'s|s|\s+is)?|list|show)\b.*\b(remember|memory|facts)\b/.test(lower);

  if (mRemember)
    return NextResponse.json({
      reply: `Got it — I'll remember that ${mRemember[1]}.`,
      memDelta: { addFacts: [mRemember[1]] },
    });
    

  if (mForget)
    return NextResponse.json({
      reply: `Okay — I forgot: "${mForget[1]}".`,
      memDelta: { removeFacts: [mForget[1]] },
    });

  if (mClear)
    return NextResponse.json({
      reply: "Cleared all memory.",
      memDelta: { removeFacts: facts },
    });

  if (mWhatRemember) {
    const list = facts.length
      ? `Here's what I remember:\n${facts.map((f, i) => `${i + 1}. ${f}`).join("\n")}`
      : "I don't remember anything yet.";
    return NextResponse.json({ reply: list });
  }

  // Delegate to active brain mode (rules | api | local)
  const { reply } = await think({ text, facts, history });
  return NextResponse.json({ reply });
}
