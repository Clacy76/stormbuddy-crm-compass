// "Ask StormBuddy" help assistant. Rule-based keyword matching — NOT connected to any AI model.
import { kb } from "./demo-data";

export const suggestedQuestions = [
  "How much does it cost to add seats?",
  "My supplier order isn't linked to a job",
  "How do I resend an e-sign link?",
  "Where does storm data come from?",
  "What does a supplement cost?",
];

const rules: { keys: string[]; reply: string }[] = [
  { keys: ["supplement", "macy"], reply: kb[3]!.a + " Track status on the job's Supplements tab." },
  { keys: ["seat", "price", "cost", "plan", "billing"], reply: kb[0]!.a + " For questions about your own account, open a billing ticket." },
  { keys: ["supplier", "order", "abc", "srs", "qxo", "material"], reply: "Orders link to a job when the supplier account and branch are mapped in Admin › Integrations. Check that the job was selected at checkout. If the order still isn't visible, escalate — an integrations specialist can trace it." },
  { keys: ["sign", "e-sign", "proposal", "expired", "link"], reply: kb[4]!.a + " Homeowners should open the newest email — older links stay expired." },
  { keys: ["storm", "noaa", "hail", "weather", "map"], reply: kb[2]!.a + " If an area shows no reports, none may have been filed; a person can double-check." },
  { keys: ["white", "label", "logo", "brand", "distributor"], reply: kb[6]!.a + " For upload problems, try a PNG under 2 MB, then escalate if it persists." },
  { keys: ["agent", "assistant", "automation"], reply: kb[5]!.a },
];

export function simulateAnswer(q: string, context?: string): string {
  const t = q.toLowerCase();
  const hit = rules.find((r) => r.keys.some((k) => t.includes(k)));
  const prefix = context ? `Based on this ticket (${context}): ` : "";
  if (hit) return prefix + hit.reply;
  return prefix + "I don't have a confident answer for that yet. I'd recommend escalating to a human support specialist so nothing gets missed.";
}
