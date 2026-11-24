import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getBusinessDocumentPdf = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input: { companyId: string; kind: "proposal" | "estimate" | "invoice" | "document"; id: string }) => {
    if (!["proposal", "estimate", "invoice", "document"].includes(input.kind) || !input.id || input.id.length > 150) throw new Error("Choose a saved document.");
    return input;
  })
  .handler(async ({ data, context }) => {
    const { authorizeBusinessMail, readBusinessDocument, makeBusinessPdf } = await import("./business-document.server");
    const ref = { kind: data.kind, id: data.id };
    await authorizeBusinessMail(context, data.companyId, ref);
    const document = await readBusinessDocument(context, data.companyId, ref);
    const { data: company, error } = await context.supabase.from("companies").select("name").eq("id", data.companyId).single();
    if (error || !company) throw new Error("Company is not available.");
    return { attachment: await makeBusinessPdf(company.name, document), title: document.title, email: document.email };
  });