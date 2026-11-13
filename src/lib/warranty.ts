import { z } from "zod";
import type { MaterialLine } from "./supplier";

export const MANUFACTURERS = ["GAF", "Owens Corning", "TAMKO"] as const;
export type Manufacturer = (typeof MANUFACTURERS)[number];
export const COMPONENT_CATEGORIES = ["unknown", "field_shingle", "deck_protection", "starter", "ridge_cap", "leak_barrier", "ventilation", "other"] as const;
export type ComponentCategory = (typeof COMPONENT_CATEGORIES)[number];

export const classificationSchema = z.object({
  category: z.enum(COMPONENT_CATEGORIES),
  manufacturerVerified: z.boolean().nullable(),
  exactProductVerified: z.boolean().nullable().default(null),
});
export type LineClassification = z.infer<typeof classificationSchema>;
export const warrantyConditionsSchema = z.object({
  contractorVerified: z.boolean(), installationReviewed: z.boolean(), registrationReviewed: z.boolean(),
});
export type WarrantyConditions = z.infer<typeof warrantyConditionsSchema>;

export const warrantyInputSchema = z.object({
  companyId: z.string().uuid(), jobId: z.string().trim().min(1).max(100), orderId: z.string().uuid().nullable(),
  requestId: z.string().uuid(), manufacturer: z.enum(MANUFACTURERS), shingleProduct: z.string().trim().min(1).max(160),
  warrantyTier: z.string().trim().min(1).max(160), cart: z.array(z.object({ sku: z.string().max(80), name: z.string().max(240), qty: z.number().int().positive(), unit: z.string().max(12), price: z.number().nullable() })).max(100),
  classifications: z.array(classificationSchema).max(100), conditions: warrantyConditionsSchema,
});

type Rule = {
  label: string; sourceUrl: string; sourceVersion: string; verifiedAt: string;
  accessories: number; allowedProducts: string[]; contractor: string;
};
export const WARRANTY_PRODUCTS: Record<Manufacturer, string[]> = {
  GAF: ["Timberline HDZ", "Timberline UHDZ", "Other / needs product verification"],
  "Owens Corning": ["Duration", "Duration FLEX", "Oakridge", "Other / needs product verification"],
  TAMKO: ["Titan XT", "StormFighter FLEX", "Heritage", "Other / needs product verification"],
};
export const WARRANTY_RULES: Record<Manufacturer, Record<string, Rule>> = {
  GAF: {
    roofing_system: { label: "GAF Roofing System Limited Warranty", sourceUrl: "https://documents.gaf.com/warranties/gaf-roofing-system-limited-warranty-reswt163-(3-23).pdf", sourceVersion: "RESWT163L · 03/2023", verifiedAt: "2026-11-13", accessories: 3, allowedProducts: ["Timberline HDZ", "Timberline UHDZ"], contractor: "No enhanced contractor certification requirement identified for this tier; installation instructions still apply." },
    system_plus: { label: "GAF System Plus Limited Warranty", sourceUrl: "https://documents.gaf.com/warranties/gaf-system-plus-limited-warranty-reswt162-legal-sample.pdf", sourceVersion: "RESWT162L · 03/2024 legal sample", verifiedAt: "2026-11-13", accessories: 4, allowedProducts: ["Timberline HDZ", "Timberline UHDZ"], contractor: "Confirm the installing contractor's current eligible GAF certification with GAF." },
  },
  "Owens Corning": {
    system_protection: { label: "System Protection Roofing System Limited Warranty", sourceUrl: "https://www.owenscorning.com/en-us/roofing/warranty", sourceVersion: "Owens Corning roofing warranty comparison · live page", verifiedAt: "2026-11-13", accessories: 3, allowedProducts: ["Duration", "Duration FLEX", "Oakridge"], contractor: "Confirm current Preferred/Platinum contractor eligibility and contractor registration duties with Owens Corning." },
    platinum_protection: { label: "Platinum Protection Roofing System Limited Warranty", sourceUrl: "https://www.owenscorning.com/en-us/roofing/warranty", sourceVersion: "Owens Corning roofing warranty comparison · live page", verifiedAt: "2026-11-13", accessories: 3, allowedProducts: ["Duration", "Duration FLEX", "Oakridge"], contractor: "Confirm current Platinum Preferred contractor status directly with Owens Corning." },
  },
  TAMKO: {
    enhanced_system: { label: "TAMKO Enhanced Limited System Warranty", sourceUrl: "https://www.tamko.com/docs/default-source/the-tamko-edge/the-tamko-edge-warranty-chart.pdf?sfvrsn=aa4726a0_12", sourceVersion: "TAMKO Edge warranty chart · sfvrsn aa4726a0_12", verifiedAt: "2026-11-13", accessories: 3, allowedProducts: ["Titan XT", "StormFighter FLEX"], contractor: "Confirm the installing contractor's current TAMKO Certified Pro eligibility for this tier." },
    shield: { label: "TAMKO Shield Enhanced Limited System Warranty", sourceUrl: "https://www.tamko.com/docs/default-source/the-tamko-edge/the-tamko-edge-warranty-chart.pdf?sfvrsn=aa4726a0_12", sourceVersion: "TAMKO Edge warranty chart · sfvrsn aa4726a0_12", verifiedAt: "2026-11-13", accessories: 4, allowedProducts: ["Titan XT", "StormFighter FLEX"], contractor: "Confirm current Platinum or Diamond Certified Pro status and workmanship-tier conditions with TAMKO." },
  },
};

export type WarrantyFinding = { kind: "missing" | "incompatible" | "unknown" | "condition"; text: string };
const accessoryCategories: ComponentCategory[] = ["deck_protection", "starter", "ridge_cap", "leak_barrier", "ventilation"];
const categoryLabels: Record<ComponentCategory, string> = { unknown: "Unclassified", field_shingle: "Field shingles", deck_protection: "Roof deck protection", starter: "Starter strip", ridge_cap: "Ridge cap", leak_barrier: "Leak barrier", ventilation: "Attic ventilation", other: "Other / not part of warranty" };

export function warrantyRule(manufacturer: Manufacturer, tier: string) {
  const rule = WARRANTY_RULES[manufacturer][tier];
  if (!rule) throw new Error("Choose a documented warranty tier");
  return rule;
}

/** Evaluates only sourced component rules. It never issues manufacturer eligibility or registration. */
export function evaluateWarranty(input: { manufacturer: Manufacturer; shingleProduct: string; warrantyTier: string; cart: MaterialLine[]; classifications: LineClassification[]; conditions: WarrantyConditions }) {
  const rule = warrantyRule(input.manufacturer, input.warrantyTier);
  const findings: WarrantyFinding[] = [];
  const present = new Set<ComponentCategory>();
  let fieldFound = false;
  if (!input.cart.length) findings.push({ kind: "missing", text: "Add the actual job materials before running the warranty check." });
  input.cart.forEach((line, index) => {
    const classification = input.classifications[index] ?? { category: "unknown" as const, manufacturerVerified: null, exactProductVerified: null };
    const label = `Line ${index + 1} (${line.name || line.sku})`;
    if (classification.category === "unknown") findings.push({ kind: "unknown", text: `${label}: classify the component or mark it outside the warranty system.` });
    if (classification.category === "other") return;
    if (classification.manufacturerVerified === false) findings.push({ kind: "incompatible", text: `${label}: marked as not verified as ${input.manufacturer}; verify an accepted alternative with the manufacturer.` });
    if (classification.manufacturerVerified == null) findings.push({ kind: "unknown", text: `${label}: manufacturer/product compatibility is unknown.` });
    if (classification.category === "field_shingle") {
      fieldFound = true;
      if (classification.exactProductVerified !== true) findings.push({ kind: "unknown", text: `${label}: exact ${input.shingleProduct} product identity is not verified.` });
    }
    if (accessoryCategories.includes(classification.category) && classification.manufacturerVerified === true) present.add(classification.category);
  });
  if (!fieldFound) findings.push({ kind: "missing", text: "No field-shingle line is classified in this cart." });
  if (!rule.allowedProducts.includes(input.shingleProduct)) findings.push({ kind: input.shingleProduct.startsWith("Other") ? "unknown" : "incompatible", text: `${input.shingleProduct} is not verified as eligible for ${rule.label}; check the current manufacturer document.` });
  if (present.size < rule.accessories) findings.push({ kind: "missing", text: `${rule.label} requires ${rule.accessories} qualifying accessory categories; ${present.size} verified categor${present.size === 1 ? "y is" : "ies are"} present.` });
  if (!input.conditions.contractorVerified) findings.push({ kind: "condition", text: `Contractor condition needs verification: ${rule.contractor}` });
  if (!input.conditions.installationReviewed) findings.push({ kind: "condition", text: "Manufacturer installation instructions, local code, ventilation and fastening conditions still need job-specific review." });
  if (!input.conditions.registrationReviewed) findings.push({ kind: "condition", text: "Registration responsibility, deadlines and required proof still need review. Registration remains pending." });
  return {
    findings,
    outcome: findings.length ? "needs_verification" as const : "review_ready" as const,
    presentAccessories: [...present].map((category) => categoryLabels[category]),
    registrationStatus: "pending" as const,
    source: { url: rule.sourceUrl, version: rule.sourceVersion, verifiedAt: rule.verifiedAt },
  };
}
