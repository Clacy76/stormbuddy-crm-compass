import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { loadProspecting } from "./stormy-prospecting.server";
import type { ProspectingResult } from "./stormy-prospecting";

const input = z.object({
  companyId: z.string().uuid(), day: z.string().max(10), timezone: z.string().max(100),
  home: z.object({ lat: z.number(), lng: z.number(), address: z.string().max(300).optional() }).optional(),
  miles: z.number().optional(), claimMonths: z.number().optional(), warnDays: z.number().optional(), includeManagers: z.boolean().optional(),
});

/** Read-only prospecting recommendation for the Daily Team Plan page. Saving stays in the plan editor. */
export const getProspectingPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth]).inputValidator((value) => input.parse(value))
  .handler(async ({ data, context }): Promise<ProspectingResult> => {
    const { companyId, ...request } = data;
    return loadProspecting(context.supabase, context.userId, companyId, request);
  });
