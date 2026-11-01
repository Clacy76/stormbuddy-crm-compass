// StormBuddy AI agent team roster. Offering descriptions only — no AI model is connected in this prototype.
export type AiAgent = { id: string; name: string; role: string; duties: string[] };

export const aiAgents: AiAgent[] = [
  { id: "alex", name: "ALEX", role: "Lead Generation Agent", duties: ["Finds storm-area prospects", "Builds lead lists", "Hands off to sales"] },
  { id: "zara", name: "Zara", role: "Social Media Agent", duties: ["Drafts posts", "Schedules content", "Tracks engagement"] },
  { id: "sage", name: "Sage", role: "SEO Specialist", duties: ["Local SEO pages", "Google Business updates", "Review responses"] },
  { id: "penny", name: "Penny", role: "Proposal Writer", duties: ["Drafts proposals", "Line-item estimates", "E-sign follow-up"] },
  { id: "wolf", name: "W.O.L.F.", role: "Emergency Response & Resources", duties: ["Storm response checklists", "Crew & material prep", "Tarp-off coordination"] },
  { id: "kevin", name: "Kevin", role: "Claims & Insurance Specialist", duties: ["Claim support", "Insurance document review", "Carrier communication"] },
  { id: "charlie", name: "Charlie", role: "Sales & Lead Specialist", duties: ["Lead scoring", "Qualification calls", "CRM updates"] },
  { id: "jared", name: "Jared", role: "Field & Production Specialist", duties: ["Inspection reports", "Photo documentation", "Damage assessment"] },
  { id: "hannah", name: "Hannah", role: "Executive Assistant", duties: ["Calendar management", "Task coordination", "Document preparation"] },
];

// Separate phone receptionist offering; call allowances are not yet finalized.
export const receptionistAgent = {
  id: "jackie",
  name: "Jackie",
  role: "AI Phone Receptionist",
  monthlyPrice: 100,
  duties: ["Answers incoming phone calls", "Captures customer details", "Routes inquiries to your team"],
};
