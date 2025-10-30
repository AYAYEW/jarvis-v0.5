import type { NextApiRequest, NextApiResponse } from "next";
import { ingestAll } from "@/lib/rag/ingest";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    await ingestAll();
    res.status(200).json({ ok: true });
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e?.message });
  }
}
