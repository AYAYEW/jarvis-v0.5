// lib/rag/embeddings.ts
import { pipeline } from "@xenova/transformers";

// Singleton pipeline (downloads the model on first use; ~90MB)
let _pipe: any;

async function getPipe() {
  if (_pipe) return _pipe;
  _pipe = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2");
  return _pipe;
}

// mean-pool last hidden state to one vector
function meanPool(arr: number[][]): number[] {
  const L = arr.length;
  const D = arr[0].length;
  const out = new Array(D).fill(0);
  for (let i = 0; i < L; i++) {
    const row = arr[i];
    for (let d = 0; d < D; d++) out[d] += row[d];
  }
  for (let d = 0; d < D; d++) out[d] /= L;
  return out;
}

export async function embed(text: string): Promise<number[]> {
  const pipe = await getPipe();
  const res = await pipe(text, { pooling: "none", normalize: true });
  // res.data: [tokens, dim]
  const tokens = res.data as number[][];
  return meanPool(tokens);
}
