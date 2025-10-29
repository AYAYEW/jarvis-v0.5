import { NextResponse } from "next/server";
import { search } from "@/lib/rag/store";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q");
  const k = Number(searchParams.get("k") || 4);
  if (!q) return NextResponse.json({ error: "q is required" }, { status: 400 });

  const results = await search(q, k);
  return NextResponse.json({ q, results });
}
