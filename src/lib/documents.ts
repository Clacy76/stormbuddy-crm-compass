export const DOC_TEMPLATES = [
  { id: "replacement", type: "contract", name: "Roof replacement agreement", body: `ROOF REPLACEMENT AGREEMENT

Contractor: {{company}}
Customer: {{customer}}
Property: {{address}}

Scope: Remove existing roofing, inspect decking, install new underlayment, flashing and shingles per manufacturer specifications, and clean up all debris.

Contract price: {{price}}
Payment: Deposit due at material delivery; balance due on completion.

Warranty: Workmanship warranty as stated in the proposal; manufacturer warranty per product.

Cancellation: Customer may cancel within 3 business days of signing.` },
  { id: "insurance", type: "authorization", name: "Insurance claim authorization", body: `INSURANCE CLAIM AUTHORIZATION

I, {{customer}}, owner of {{address}}, authorize {{company}} to communicate with my insurance company about my storm damage claim, attend the adjuster inspection and receive claim documents.

Agreed scope and pricing will follow the insurance approved scope. Customer remains responsible for the deductible.` },
  { id: "repair", type: "authorization", name: "Repair authorization", body: `REPAIR AUTHORIZATION

{{customer}} authorizes {{company}} to perform roof repairs at {{address}} for {{price}}.

Work will be completed in a workmanlike manner. Any additional damage found will be reported before extra work is done.` },
  { id: "change", type: "change_order", name: "Change order", body: `CHANGE ORDER

Project: {{address}}
Customer: {{customer}}
Contractor: {{company}}

Change description:

Price adjustment: {{price}}

All other terms of the original agreement remain unchanged.` },
] as const;

export function fillTemplate(body: string, v: Record<string, string>): string {
  return body.replace(/\{\{(\w+)\}\}/g, (_, k: string) => (v[k] && v[k].trim()) || `[${k}]`);
}

const LABELS: Record<string, string> = { draft: "Draft", sent: "Awaiting signature", viewed: "Viewed", signed: "Signed", expired: "Expired", voided: "Voided" };
export const docStatusLabel = (s: string) => LABELS[s] ?? s;
