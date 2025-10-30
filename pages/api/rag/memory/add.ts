import type { NextApiRequest, NextApiResponse } from "next";
import path from "path";
import fs from "fs/promises";
import { embed } from "@/lib/rag/embed";
import { upsertChunks } from "@/lib/rag/db";

const MEMORY_FILE = path.resolve(process.cwd(), "data/knowledge/memory.txt");

export const config = {
  api: { bodyParser: true },
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method !== "POST") {
      return res.status(405).json({ ok: false, error: "POST only" });
    }

    const raw = (req.body?.text ?? "").toString().trim();
    if (!raw) return res.status(400).json({ ok: false, error: "Empty memory text" });

    // 1) Ensure dir exists
    await fs.mkdir(path.dirname(MEMORY_FILE), { recursive: true });

    // 2) Append line
    const line = `- ${new Date().toISOString()} ${raw}\n`;
    await fs.appendFile(MEMORY_FILE, line, "utf-8");

    // 3) Index just this line (no full re-ingest)
    const vector = await embed(line);
    await upsertChunks([{
      source: "memory.txt",
      tags: ["memory"],
      text: line,
      order: Date.now(),
      vector,
    }]);

    return res.status(200).json({ ok: true, saved: line });
  } catch (e: any) {
    console.error("MEMORY_ADD_ERROR:", e?.message || e);
    return res.status(500).json({ ok: false, error: e?.message || "Unknown error" });
  }
}
