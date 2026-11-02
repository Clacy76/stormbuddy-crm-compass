import { queryOptions } from "@tanstack/react-query";
import { getLeadGeneration } from "./lead-generation.functions";
export const leadGenerationQuery = (companyId: string, userId: string) => queryOptions({
  queryKey: ["lead-generation", companyId, userId], queryFn: () => getLeadGeneration({ data: { companyId } }), staleTime: 60_000,
});