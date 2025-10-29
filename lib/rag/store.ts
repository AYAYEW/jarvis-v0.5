// lib/rag/store.ts
import fs from "node:fs";
import path from "node:path";
import { embed } from "./embeddings";

type Meta = Record<string, any>;

type IndexFile = {
  dim: number;
  items: { id: string; text: string; meta: Meta; vec: number[] }[];
};

const INDEX_PATH = path.join(process.cwd(), ".rag", "index.json");

function ensureDir() {
  const dir = path.dirname(INDEX_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

export function loadIndex(): IndexFile {
  try {
    const raw = fs.readFileSync(INDEX_PATH, "utf-8");
    return JSON.parse(raw) as IndexFile;
  } catch {
    return { dim: 0, items: [] };
  }
}

export function saveIndex(idx: IndexFile) {
  ensureDir();
  fs.writeFileSync(INDEX_PATH, JSON.stringify(idx), "utf-8");
}

export async function addDoc(text: string, meta: Meta, idx?: IndexFile) {
  const index = idx ?? loadIndex();
  const vec = await embed(text);
  if (index.dim === 0) index.dim = vec.length;
  index.items.push({ id: `${index.items.length + 1}`, text, meta, vec });
  if (!idx) saveIndex(index);
  return index;
}

export async function addDocs(chunks: { text: string; meta: Meta }[]) {
  let idx = loadIndex();
  for (const c of chunks) {
    idx = await addDoc(c.text, c.meta, idx);
  }
  saveIndex(idx);
}

function cosine(a: number[], b: number[]) {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) + 1e-8);
}

export async function search(query: string, k = 4) {
  const idx = loadIndex();
  if (idx.items.length === 0) return [];
  const qvec = await embed(query);
  return idx.items
    .map((it) => ({ ...it, score: cosine(qvec, it.vec) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map(({ id, text, meta, score }) => ({ id, text, meta, score }));
}

// simple chunker
export function chunk(text: string, size = 700, overlap = 100) {
  const out: { text: string }[] = [];
  for (let i = 0; i < text.length; i += (size - overlap)) {
    const part = text.slice(i, i + size);
    out.push({ text: part });
    if (i + size >= text.length) break;
  }
  return out;
}
