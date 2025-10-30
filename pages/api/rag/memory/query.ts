// pages/api/rag/memory/query.ts
import type { NextApiRequest, NextApiResponse } from "next";
import fs from "fs/promises";
import path from "path";
import { embed } from "@/lib/rag/embed";
import { similaritySearch } from "@/lib/rag/db";

const MEMORY_FILE = path.resolve(process.cwd(), "data/knowledge/memory.txt");

/** tiny helper: ask Ollama to summarize; returns "" if not available */
async function summarize(context: string, question: string): Promise<string> {
  try {
    const tags = await fetch("http://localhost:11434/api/tags");
    if (!tags.ok) return "";
    const { models } = await tags.json();
    const name =
      (models?.map((m: any) => m?.name).find((n: string) =>
        /^dolphin-llama3|llama3/i.test(n)
      )) || "";

    if (!name) return "";

    const r = await fetch("http://localhost:11434/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: name,
        prompt:
          `You are concise.\nQuestion: ${question}\n` +
          `Context (memory snippets):\n${context}\n` +
          `Answer briefly using ONLY the context. If no answer, say "I don't have this yet."`,
        stream: false,
        options: { temperature: 0.2 },
      }),
    });

    const j = await r.json();
    return typeof j?.response === "string" ? j.response.trim() : "";
  } catch {
    return "";
  }
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const q =
      String((req.method === "POST" ? req.body?.q : req.query?.q) ?? "").trim();
    const topK = Number(
      (req.method === "POST" ? req.body?.topK : req.query?.topK) ?? 8
    );
    if (!q) {
      return res
        .status(200)
        .json({ answer: "Ask me a question about your memories.", citations: [] });
    }

    // 1) Try vector DB first
    const qv = await embed(q);
    const rawAny: any = await similaritySearch(qv, topK * 3);
    let hits: any[] = (Array.isArray(rawAny) ? rawAny : []).filter((h: any) => {
      const s = String(h?.source || "").toLowerCase();
      return s === "memory.txt" || s.endsWith("/memory.txt") || s.includes("memory");
    });

    // 2) If DB is empty, FALL BACK to memory.txt directly
    if (!hits.length) {
      try {
        const text = await fs.readFile(MEMORY_FILE, "utf-8");
        const lines = text
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(-100); // last 100 lines max
        hits = lines.map((l) => ({ source: "memory.txt", text: l }));
      } catch {
        // file may not exist yet
      }
    }

    const context = hits.map((h, i) => `[#${i + 1}] ${h.text}`).join("\n");
    let answer = await summarize(context, q);
    if (!answer) {
      answer = hits.length
        ? "Here’s what I have:\n" +
          hits.slice(0, topK).map((h, i) => `- [#${i + 1}] ${String(h.text).slice(0, 140)}`).join("\n")
        : "I don't have this yet.";
    }

    return res.status(200).json({
      answer,
      citations: hits.slice(0, topK).map((h) => ({ source: h.source, text: h.text })),
    });
  } catch (e: any) {
    console.error("MEMORY_QUERY_ERROR:", e?.message || e);
    return res
      .status(200)
      .json({ answer: "I hit a snag querying memory.", citations: [] });
  }
}
