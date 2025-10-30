import { pipeline } from "@xenova/transformers";

let _embedder: any;

export async function getEmbedder() {
  if (!_embedder) {
    _embedder = await pipeline(
      "feature-extraction",
      // Small, fast, solid quality:
      "Xenova/all-MiniLM-L6-v2"
    );
  }
  return _embedder;
}

export async function embed(text: string): Promise<number[]> {
  const emb = await (await getEmbedder())(text, { pooling: "mean", normalize: true });
  // emb is a TypedArray; convert to plain number[]
  return Array.from(emb.data as Float32Array);
}
