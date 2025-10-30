// pages/api/rag/query.ts
import type { NextApiRequest, NextApiResponse } from "next";
import { ragQuery } from "@/lib/rag/query";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const qRaw = req.method === "POST" ? req.body?.query : req.query?.query;
    const q = String(qRaw ?? "").trim();
    const topK = Number((req.method === "POST" ? req.body?.topK : req.query?.topK) ?? 6);

    if (!q) return res.status(200).json({ answer: "Say something and I’ll help 🙂", citations: [] });

    const result = await ragQuery(q, topK);
    if (!result?.answer) result.answer = "Here’s what I have.";
    return res.status(200).json(result);
  } catch (e: any) {
    console.error("RAG_QUERY_ERROR:", e?.message || e);
    return res.status(200).json({ answer: "I hit a snag while thinking. Ask again?", citations: [] });
  }
}
