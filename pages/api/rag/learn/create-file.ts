import type { NextApiRequest, NextApiResponse } from "next";
import fs from "fs/promises";
import path from "path";
import { embed } from "@/lib/rag/embed";
import { chunkText } from "@/lib/rag/splitter";
import { upsertChunks } from "@/lib/rag/db";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const { topic, summary } = req.body as { topic: string; summary: string };
    if (!topic?.trim() || !summary?.trim()) return res.status(400).json({ ok: false, error: "Need topic & summary" });

    const safe = topic.toLowerCase().replace(/[^a-z0-9\-]+/g, "-");
    const fileName = `${safe}.md`;
    const full = path.join(process.cwd(), "data/knowledge", fileName);

    const md = `# ${topic}\n\n${summary.trim()}\n`;
    await fs.writeFile(full, md, "utf-8");

    // index it right away
    const chunks = chunkText(summary.trim());
    const rows = await Promise.all(chunks.map(async (text, i) => ({
      source: fileName,
      tags: [safe, "learned"],
      text,
      order: i,
      vector: await embed(text)
    })));
    await upsertChunks(rows);

    res.status(200).json({ ok: true, file: fileName });
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e?.message });
  }
}
