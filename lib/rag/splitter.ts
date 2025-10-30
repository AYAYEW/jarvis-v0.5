import { unified } from "remark";
import strip from "remark-strip-markdown";

export async function mdToText(md: string) {
  const file = await unified().use(strip).process(md);
  return String(file);
}

export function chunkText(text: string, chunkSize = 900, overlap = 150) {
  const chunks: string[] = [];
  let i = 0;
  while (i < text.length) {
    const end = Math.min(i + chunkSize, text.length);
    const piece = text.slice(i, end);
    chunks.push(piece.trim());
    i = end - overlap;
    if (i < 0) i = 0;
    if (i >= text.length) break;
  }
  return chunks.filter(Boolean);
}
