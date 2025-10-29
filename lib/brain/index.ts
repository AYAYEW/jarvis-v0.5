// lib/brain/index.ts
import { handleRules } from "./rules";

export type BrainInput = {
  text: string;
  facts: string[];
  history: { role: "user" | "assistant"; content: string }[];
};

export async function think(input: BrainInput) {
  // For now, just use your rule-based brain
  return handleRules(input);
}
