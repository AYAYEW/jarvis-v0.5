export type Msg = { role: "user" | "assistant"; content: string };
export type BrainInput = { text: string; facts: string[]; history: Msg[] };

export async function handleRules({ text, facts, history }: BrainInput) {
  const raw = (text || "").trim();
  const lower = raw.toLowerCase();

  const mWhatRemember = /^(what(?:'s|s|\s+is)?|list|show)\b.*\b(remember|memory|facts)\b/.test(lower);
  if (mWhatRemember) {
    if (!facts.length) return { reply: "I don't remember anything yet. Say “remember that I like tea.”" };
    return { reply: `Here's what I remember:\n${facts.map((f, i) => `${i + 1}. ${f}`).join("\n")}` };
  }

  if (/^do you remember\??$/.test(lower)) {
    return { reply: "the 21st night of September" };
  }
  if (/^what's your name\??$/.test(lower)) {
    return { reply: "What's your name" };
  }

  if (/^(hi|hey|hello|hallo|yo)\b/.test(lower)) {
    const known = facts.length ? ` I know ${facts.length} thing${facts.length > 1 ? "s" : ""} about you.` : "";
    return { reply: `Hey! How can I help?${known}` };
  }

  if (/\b(thanks|thank you|ty)\b/.test(lower)) return { reply: "Anytime!" };
  if (/\b(who are you|what are you)\b/.test(lower)) return { reply: "I'm Jarvis v0 — the prototipe" };
  if (/^(help|\?)$/.test(lower) || /\bhelp\b/.test(lower)) {
    return {
      reply: [
        "You can say:",
        "• “remember that I like green tea”",
        "• “what do you remember?”",
        "• “forget that I like green tea”",
        "• ask me a question; I'll reply briefly (no web/tools in v0)"
      ].join("\n")
    };
  }

  const likes = facts.filter(f => /\b(i )?like\b/i.test(f));
  const hint = likes.length ? ` Noted you like ${likes.map(f => f.replace(/^.*?\blike\b/i, "").trim()).join(", ")}.` : "";

  if (lower.endsWith("?")) {
    return { reply: `Short take (v0, no tools): ${raw.replace(/\?$/, "")}? Interesting!${hint} Want me to remember something about it?` };
  }

  return { reply: `You said: "${raw}".${hint} Say “remember that …” to store a fact, or “what do you remember?”.` };
}
