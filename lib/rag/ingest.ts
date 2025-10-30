import fs from "fs/promises";
import path from "path";
import matter from "gray-matter";
import { mdToText, chunkText } from "./splitter";
import { embed } from "./embed";
import { upsertChunks } from "./db";

const ROOT = path.join(process.cwd(), "data/knowledge");

function inferTags(file: string) {
  const base = path.basename(file);
  if (base === "memory.txt") return ["memory"];
  if (base === "user-profile.md") return ["profile"];
  if (base === "ai.md") return ["ai"];
  if (base === "tech.md") return ["web","tech"];
  return [];
}

export async function ingestAll() {
  const files = await fs.readdir(ROOT);
  const targets = files.filter(f => f.endsWith(".md") || f.endsWith(".txt"));

  for (const f of targets) {
    const full = path.join(ROOT, f);
    const raw = await fs.readFile(full, "utf-8");
    const body = f.endsWith(".md") ? matter(raw).content : raw;
    const plain = await mdToText(body);
    const chunks = chunkText(plain);

    const rows = await Promise.all(chunks.map(async (text, i) => ({
      source: f,
      tags: inferTags(f),
      text,
      order: i,
      vector: await embed(text),
    })));

    await upsertChunks(rows);
  }
}
