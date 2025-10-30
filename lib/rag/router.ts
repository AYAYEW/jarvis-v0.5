export const ROUTES = [
  {
    test: /\b(remember|memory|preference|like|love|favorite|favourite|profile|about\s+me|who\s+am\s+i|what\s+do\s+i\s+like|my\s+preferences?)\b/i,
    prefer: ["memory.txt", "user-profile.md"],
    tags: ["memory", "profile"]
  },
  {
    test: /\b(who\s+are\s+you|what\s+are\s+you|about\s+you|jarvis|system|rules?)\b/i,
    prefer: ["ai.md", "user-profile.md"],
    tags: ["meta"]
  },
  {
    test: /\b(node|next\.js|react|tailwind|supabase|typescript|ts|vercel)\b/i,
    prefer: ["tech.md"],
    tags: ["web"]
  }
];

export function routeQuery(q: string) {
  for (const r of ROUTES) if (r.test.test(q)) return { prefer: r.prefer, tags: r.tags };
  return { prefer: [], tags: [] };
}
