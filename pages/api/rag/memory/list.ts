// pages/api/rag/memory/list.ts
import type { NextApiRequest, NextApiResponse } from "next";
import fs from "fs/promises";
import path from "path";
import { similaritySearch } from "@/lib/rag/db";
import { embed } from "@/lib/rag/embed";

const MEMORY_FILE = path.resolve(process.cwd(), "data/knowledge/memory.txt");

export default async function handler(_req: NextApiRequest, res: NextApiResponse) {
  try {
    let rows: any[] = [];
    try {
      const qv = await embed("memory check");
      const raw: any = await similaritySearch(qv, 100);
      rows = (Array.isArray(raw) ? raw : []).filter((h: any) => {
        const s = String(h?.source || "").toLowerCase();
        return s === "memory.txt" || s.endsWith("/memory.txt") || s.includes("memory");
      });
    } catch { /* ignore */ }

    if (!rows.length) {
      try {
        const text = await fs.readFile(MEMORY_FILE, "utf-8");
        const lines = text
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(-100);
        rows = lines.map((l) => ({ source: "memory.txt", text: l }));
      } catch { /* ignore */ }
    }

    return res.status(200).json({
      count: rows.length,
      samples: rows.slice(0, 10).map((r) => ({
        source: r.source,
        text: String(r.text || "").slice(0, 160),
      })),
    });
  } catch (e: any) {
    res.status(500).json({ error: e?.message || "list failed" });
  }
}
