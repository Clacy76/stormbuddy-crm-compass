import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { demoReadiness, INTERNAL_DEMO_COMPANY_ID, INTERNAL_DEMO_PARTNERS, internalToolAccess } from "@/lib/internal-demo";

/** Company-scoped, secret-free readiness for the three explicitly authorized internal demo partners. */
export const getInternalDemoReadiness = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const partner = INTERNAL_DEMO_PARTNERS.find((p) => p.userId === context.userId);
    if (!partner) throw new Error("This readiness view is limited to the authorized internal demo partners.");
    const [{ data: owner, error: ownerError }, { data: grants, error: grantError }] = await Promise.all([
      context.supabase.rpc("has_company_role", { _company: INTERNAL_DEMO_COMPANY_ID, _roles: ["owner"] }),
      context.supabase.from("internal_tool_grants").select("user_id,kind,scope,revoked_at").eq("company_id", INTERNAL_DEMO_COMPANY_ID).eq("user_id", context.userId).is("revoked_at", null),
    ]);
    if (ownerError || grantError) throw new Error("Internal demo access could not be verified.");
    if (!owner || !internalToolAccess(grants ?? [], context.userId, "all_tools")) throw new Error("An active owner-internal demo grant is required.");

    const { supabaseAdmin: a } = await import("@/integrations/supabase/client.server");
    const [company, partners, measurements, suppliers, qxo, qbo, mail, meetings, agents, numbers, bindings] = await Promise.all([
      a.from("companies").select("id,name,is_sandbox").eq("id", INTERNAL_DEMO_COMPANY_ID).single(),
      a.from("company_members").select("user_id,role").eq("company_id", INTERNAL_DEMO_COMPANY_ID).in("user_id", INTERNAL_DEMO_PARTNERS.map((p) => p.userId)),
      a.from("roof_measurements").select("id", { count: "exact", head: true }).eq("company_id", INTERNAL_DEMO_COMPANY_ID).eq("status", "done"),
      a.from("supplier_connections").select("id", { count: "exact", head: true }).eq("company_id", INTERNAL_DEMO_COMPANY_ID),
      a.from("qxo_connections").select("company_id", { count: "exact", head: true }).eq("company_id", INTERNAL_DEMO_COMPANY_ID),
      a.from("qbo_connections").select("id", { count: "exact", head: true }).eq("company_id", INTERNAL_DEMO_COMPANY_ID),
      a.from("app_user_connections").select("id", { count: "exact", head: true }).eq("user_id", context.userId),
      a.from("company_meeting_connections").select("id", { count: "exact", head: true }).eq("company_id", INTERNAL_DEMO_COMPANY_ID).eq("host_user_id", context.userId),
      a.from("phone_agents").select("id", { count: "exact", head: true }).eq("company_id", INTERNAL_DEMO_COMPANY_ID),
      a.from("phone_numbers").select("id", { count: "exact", head: true }).eq("company_id", INTERNAL_DEMO_COMPANY_ID).eq("status", "assigned"),
      a.from("harborshield_bindings").select("id", { count: "exact", head: true }).eq("company_id", INTERNAL_DEMO_COMPANY_ID),
    ]);
    const failed = Object.entries({ company, partners, measurements, suppliers, qxo, qbo, mail, meetings, agents, numbers, bindings }).filter(([, r]) => r.error).map(([k]) => k);
    if (failed.length) throw new Error(`Demo readiness could not load: ${failed.join(", ")}. No partial status is shown.`);
    if (!company.data) throw new Error("The internal demo company could not be found.");
    if (company.data.is_sandbox) throw new Error("Internal demo grants are not available to supplier sandboxes.");

    return {
      company: { id: company.data.id, name: company.data.name },
      currentPartner: partner,
      partners: INTERNAL_DEMO_PARTNERS.map((p) => ({ ...p, role: partners.data?.find((m) => m.user_id === p.userId)?.role ?? "not a member" })),
      paidSubscriptionCreated: false as const,
      externalActionsEnabled: false as const,
      tools: demoReadiness({
        measurementProvider: Boolean(process.env["LOVABLE_API_KEY"] && process.env["GOOGLE_MAPS_API_KEY"]),
        savedMeasurements: measurements.count ?? 0,
        aiConfigured: Boolean(process.env["LOVABLE_API_KEY"]),
        appEmailConfigured: Boolean(process.env["LOVABLE_API_KEY"]),
        personalMailConnected: (mail.count ?? 0) > 0,
        supplierConnections: (suppliers.count ?? 0) + (qxo.count ?? 0),
        quickBooksConnected: (qbo.count ?? 0) > 0,
        meetingConnections: meetings.count ?? 0,
        twilioConfigured: Boolean(process.env["TWILIO_API_KEY"]),
        phoneAgents: agents.count ?? 0,
        phoneNumbers: numbers.count ?? 0,
        harborShieldBindings: bindings.count ?? 0,
        liveStripeKey: Boolean(process.env["STRIPE_LIVE_API_KEY"]),
      }),
    };
  });
