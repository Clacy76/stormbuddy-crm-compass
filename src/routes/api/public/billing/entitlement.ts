// Billing bridge receiver: Stormbuddy 2.0 (the marketing/billing site) POSTs signed
// entitlement events here after Stripe confirms payment. This is the ONLY path that
// creates CRM company access from a purchase — unsigned or unpaid events change nothing.
// Contract: docs/billing-bridge-contract.md
import { createFileRoute } from "@tanstack/react-router";
import { billingEventSchema, hasAccess, hasPaidFirstOnDoor, isLiveEntitlement, mapProduct, seatLimit, type BillingEvent } from "@/lib/billing-bridge";

async function verifySignature(req: Request, body: string): Promise<void> {
  const secret = process.env["BILLING_BRIDGE_SECRET"];
  if (!secret) throw new Error("not_configured");
  const header = req.headers.get("x-billing-signature");
  if (!header) throw new Error("Missing signature");
  let timestamp: string | undefined;
  const signatures: string[] = [];
  for (const part of header.split(",")) {
    const [key, value] = part.split("=", 2) as [string, string?];
    if (key === "t" && value) timestamp = value;
    if (key === "v1" && value) signatures.push(value);
  }
  if (!timestamp || signatures.length === 0) throw new Error("Invalid signature format");
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) throw new Error("Signature timestamp too old");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signed = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${body}`));
  const expected = Buffer.from(new Uint8Array(signed)).toString("hex");
  if (!signatures.includes(expected)) throw new Error("Invalid signature");
}

async function provision(event: BillingEvent): Promise<{ provisioned: boolean; reason?: string; companyId?: string }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const area = mapProduct(event.subscription.product_key);

  // BuddyScope is a separate app: record the entitlement for audit but never create CRM access.
  if (area === "buddyscope") {
    await supabaseAdmin.from("billing_entitlements").upsert({
      company_id: null, environment: event.environment, external_company_id: event.company.external_company_id,
      external_user_id: event.customer.external_user_id ?? null, external_customer_id: event.subscription.customer_id ?? null,
      external_subscription_id: event.subscription.id, product_key: event.subscription.product_key, product_area: "buddyscope",
      status: event.subscription.status, owner_email: event.customer.email, updated_at: new Date().toISOString(),
    }, { onConflict: "external_subscription_id,environment" });
    return { provisioned: false, reason: "buddyscope_is_a_separate_app" };
  }
  if (area === "unknown") return { provisioned: false, reason: "unknown_product_key" };

  // Find or create the CRM auth user for the owner email. New users set their password
  // via the sign-in page's reset flow; no password is ever sent through this bridge.
  const { data: list } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  let userId = list?.users.find((u) => u.email?.toLowerCase() === event.customer.email.toLowerCase())?.id;
  if (!userId) {
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: event.customer.email, email_confirm: true, password: crypto.randomUUID() + crypto.randomUUID(),
      user_metadata: { full_name: event.customer.name ?? "", provisioned_by: "billing_bridge" },
    });
    if (error || !created.user) throw new Error(`Could not create user: ${error?.message ?? "unknown"}`);
    userId = created.user.id;
  }

  // Reuse the company already linked to this external account, else create one.
  const { data: existing } = await supabaseAdmin.from("billing_entitlements")
    .select("company_id").eq("external_company_id", event.company.external_company_id)
    .eq("environment", event.environment).eq("product_area", "crm").not("company_id", "is", null).limit(1).maybeSingle();
  let companyId = existing?.company_id as string | undefined;
  if (!companyId) {
    const { data: company, error } = await supabaseAdmin.from("companies")
      .insert({ name: event.company.name, created_by: userId }).select("id").single();
    if (error || !company) throw new Error(`Could not create company: ${error?.message ?? "unknown"}`);
    companyId = company.id;
  }

  // Owner membership is idempotent.
  await supabaseAdmin.from("company_members").upsert({ company_id: companyId, user_id: userId, role: "owner" }, { onConflict: "company_id,user_id" });

  await supabaseAdmin.from("billing_entitlements").upsert({
    company_id: companyId, environment: event.environment, external_company_id: event.company.external_company_id,
    external_user_id: event.customer.external_user_id ?? null, external_customer_id: event.subscription.customer_id ?? null,
    external_subscription_id: event.subscription.id, product_key: event.subscription.product_key, product_area: "crm",
    status: event.subscription.status, seat_limit: seatLimit(event.subscription.extra_seats),
    agents: event.subscription.agents, jackie: event.subscription.jackie, billing_cycle: event.subscription.billing_cycle,
    current_period_end: event.subscription.current_period_end ?? null, owner_email: event.customer.email,
    updated_at: new Date().toISOString(),
  }, { onConflict: "external_subscription_id,environment" });

  // Only signed live proof activates the separate add-on; Jackie/Core do not.
  if (event.environment === 'live') {
    const addon = event.subscription.first_on_door;
    if (addon) {
      const { error } = await supabaseAdmin.from('first_on_door_entitlements').upsert({
        company_id: companyId, subscription_reference: event.subscription.id,
        environment: 'live', payment_verified: addon.payment_verified,
        stripe_price_id: addon.stripe_price_id, stripe_invoice_id: addon.stripe_invoice_id,
        verified_at: new Date().toISOString(), valid_until: addon.paid_through,
        active: hasPaidFirstOnDoor(event),
        tier: addon.tier ?? 'unverified',
      }, { onConflict: 'company_id' });
      if (error) throw new Error('Could not record verified premium entitlement');
    } else {
      const { error } = await supabaseAdmin.from('first_on_door_entitlements').update({ active: false })
        .eq('company_id', companyId).eq('subscription_reference', event.subscription.id);
      if (error) throw new Error('Could not revoke absent premium entitlement');
    }
  }
  return { provisioned: true, companyId };
}

export const Route = createFileRoute("/api/public/billing/entitlement")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = await request.text();
        try {
          await verifySignature(request, body);
        } catch (e) {
          if ((e as Error).message === "not_configured") {
            console.error("Billing bridge received an event but BILLING_BRIDGE_SECRET is not configured");
            return Response.json({ received: false, error: "bridge_not_configured" }, { status: 503 });
          }
          return new Response("Invalid signature", { status: 401 });
        }

        const parsed = billingEventSchema.safeParse(JSON.parse(body));
        if (!parsed.success) return Response.json({ received: false, error: "invalid_payload" }, { status: 400 });
        const event = parsed.data;

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        // Idempotency: first writer wins; a retried event is acknowledged without reprocessing.
        const { error: dedupeError } = await supabaseAdmin.from("billing_events").insert({
          event_id: event.event_id, environment: event.environment, kind: event.kind, payload: event,
        });
        if (dedupeError?.code === "23505") return Response.json({ received: true, duplicate: true });
        if (dedupeError) {
          console.error("Billing bridge dedupe failed:", dedupeError.message);
          return Response.json({ received: false, error: "storage_error" }, { status: 500 });
        }

        try {
          const result = await provision(event);
          return Response.json({
            received: true, ...result,
            live_access: isLiveEntitlement(event.environment, event.subscription.status, event.subscription.current_period_end),
            access_now: hasAccess(event.subscription.status, event.subscription.current_period_end),
          });
        } catch (e) {
          console.error("Billing bridge provisioning failed:", e);
          return Response.json({ received: false, error: "provisioning_failed" }, { status: 500 });
        }
      },
    },
  },
});
