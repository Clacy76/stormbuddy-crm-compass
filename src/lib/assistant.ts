// Simulated "Ask StormBuddy" assistant. Rule-based keyword matching — NOT connected to any AI model.
import { kb } from "./demo-data";

export const suggestedQuestions = [
  "How much does it cost to add seats?",
  "My supplier order isn't linked to a job",
  "How do I resend an e-sign link?",
  "Where does storm data come from?",
  "What does a supplement cost?",
];

const rules: { keys: string[]; reply: string }[] = [
  { keys: ["seat", "price", "cost", "plan", "billing"], reply: kb[0]!.a + " I can open a billing ticket if you'd like a person to confirm proration for your account." },
  { keys: ["supplier", "order", "abc", "srs", "qxo", "material"], reply: "Orders link to a job when the supplier account and branch are mapped in Admin › Integrations. Check that the job was selected at checkout. If the order still isn't visible, escalate — an integrations specialist can trace it. (Simulated guidance, no account was checked.)" },
  { keys: ["sign", "e-sign", "proposal", "expired", "link"], reply: kb[4]!.a + " Homeowners should open the newest email — older links stay expired." },
  { keys: ["storm", "noaa", "hail", "weather", "map"], reply: kb[2]!.a + " Coverage gaps for a county can happen when no reports were filed; a human can confirm." },
  { keys: ["supplement"], reply: kb[3]!.a + " Track status on the job's Supplements tab." },
  { keys: ["white", "label", "logo", "brand", "distributor"], reply: kb[6]!.a + " For upload problems, try a PNG under 2 MB, then escalate if it persists." },
  { keys: ["agent", "assistant", "automation"], reply: kb[5]!.a },
];

export function simulateAnswer(q: string, context?: string): string {
  const t = q.toLowerCase();
  const hit = rules.find((r) => r.keys.some((k) => t.includes(k)));
  const prefix = context ? `Based on this ticket (${context}): ` : "";
  if (hit) return prefix + hit.reply;
  return prefix + "I don't have a confident answer for that in this demo knowledge base. I'd recommend escalating to a human support specialist so nothing gets missed.";
}
