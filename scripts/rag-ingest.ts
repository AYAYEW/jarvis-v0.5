// scripts/rag-ingest.ts
import fs from "node:fs";
import path from "node:path";
import { addDocs, chunk } from "../lib/rag/store";

async function main() {
  const root = path.join(process.cwd(), "data", "knowledge");
  if (!fs.existsSync(root)) {
    console.error("No data/knowledge folder found.");
    process.exit(1);
  }

  const files = fs.readdirSync(root).filter(f => f.endsWith(".md") || f.endsWith(".txt"));
  if (!files.length) {
    console.log("No .md or .txt files to ingest.");
    process.exit(0);
  }

  for (const file of files) {
    const full = path.join(root, file);
    const raw = fs.readFileSync(full, "utf-8");
    const pieces = chunk(raw).map(p => ({ text: p.text, meta: { source: file } }));
    await addDocs(pieces);
    console.log(`Ingested ${file} -> ${pieces.length} chunks`);
  }

  console.log("Index written to .rag/index.json");
}

main().catch((e) => { console.error(e); process.exit(1); });
