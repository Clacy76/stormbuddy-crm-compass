// Billing bridge receiver: Stormbuddy 2.0 (the marketing/billing site) POSTs signed
// entitlement events here after Stripe confirms payment. This is the ONLY path that
// creates CRM company access from a purchase — unsigned or unpaid events change nothing.
// Contract: docs/billing-bridge-contract.md
import { createFileRoute } from "@tanstack/react-router";
import { billingEventSchema, hasAccess, hasPaidFirstOnDoor, isLiveEntitlement, isStaleBillingEvent, mapProduct, seatLimit, type BillingEvent } from "@/lib/billing-bridge";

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

async function provision(
  event: BillingEvent,
  claimedCompanyId?: string,
): Promise<{ provisioned: boolean; reason?: string; companyId?: string }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const area = mapProduct(event.subscription.product_key);
  if (area === "unknown") return { provisioned: false, reason: "unknown_product_key" };

  // Reject old snapshots before creating users, companies or memberships. A retry of the
  // same event remains eligible so a failed partial activation can finish safely.
  const { data: current, error: currentError } = await supabaseAdmin.from("billing_entitlements")
    .select("company_id, source_event_id, source_occurred_at")
    .eq("external_subscription_id", event.subscription.id)
    .eq("environment", event.environment)
    .maybeSingle();
  if (currentError) throw new Error(`Could not check subscription ordering: ${currentError.message}`);
  if (current && isStaleBillingEvent(current, event)) return { provisioned: false, reason: "stale_event" };

  const source = {
    source_event_id: event.event_id,
    source_occurred_at: event.occurred_at,
  };

  // BuddyScope is a separate app: record the entitlement for audit but never create CRM access.
  if (area === "buddyscope") {
    const { error } = await supabaseAdmin.from("billing_entitlements").upsert({
      company_id: null, environment: event.environment, external_company_id: event.company.external_company_id,
      external_user_id: event.customer.external_user_id ?? null, external_customer_id: event.subscription.customer_id ?? null,
      external_subscription_id: event.subscription.id, product_key: event.subscription.product_key, product_area: "buddyscope",
      status: event.subscription.status, owner_email: event.customer.email, updated_at: new Date().toISOString(), ...source,
    }, { onConflict: "external_subscription_id,environment" });
    if (error) throw new Error(`Could not record BuddyScope entitlement: ${error.message}`);
    return { provisioned: false, reason: "buddyscope_is_a_separate_app" };
  }

  // Resolve the complete auth directory through a service-only database function; a
  // paginated browser-style user list could miss an existing account and create a duplicate.
  // New users set their password through the normal sign-in page recovery flow.
  const findUserId = async (): Promise<string | undefined> => {
    const { data, error } = await supabaseAdmin.rpc("find_billing_user_id", { p_email: event.customer.email });
    if (error) throw new Error(`Could not resolve owner account: ${error.message}`);
    return data ?? undefined;
  };
  let userId = await findUserId();
  if (!userId) {
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: event.customer.email, email_confirm: true, password: crypto.randomUUID() + crypto.randomUUID(),
      user_metadata: { full_name: event.customer.name ?? "", provisioned_by: "billing_bridge" },
    });
    // A concurrent activation may have created the same verified email first. Re-resolve
    // instead of failing permanently or creating a second identity on retry.
    userId = created.user?.id ?? await findUserId();
    if (!userId) throw new Error(`Could not create user: ${error?.message ?? "unknown"}`);
  }

  // The database claim serializes events for the same external company. This preserves
  // sandbox isolation and prevents simultaneous subscriptions from creating two tenants.
  const existingCompanyId = claimedCompanyId ?? current?.company_id ?? undefined;
  const { data: claimedCompany, error: companyError } = await supabaseAdmin.rpc("claim_billing_company", {
    p_event_id: event.event_id,
    p_name: event.company.name,
    p_owner_id: userId,
    p_external_company_id: event.company.external_company_id,
    ...(existingCompanyId ? { p_existing_company_id: existingCompanyId } : {}),
  });
  if (companyError || !claimedCompany) throw new Error(`Could not claim company: ${companyError?.message ?? "unknown"}`);
  const companyId = claimedCompany;

  // Sandbox companies retain their one-workspace-per-login guard. Registration is allowed
  // only for this actively claimed, email-matching billing event; supplier sandboxes stay separate.
  if (event.environment === "sandbox") {
    const { error: sandboxError } = await supabaseAdmin.rpc("register_billing_sandbox_owner", {
      p_event_id: event.event_id,
      p_user_id: userId,
      p_rep_name: event.customer.name ?? event.customer.email.split("@", 1)[0] ?? "Billing owner",
    });
    if (sandboxError) throw new Error(`Could not register sandbox owner: ${sandboxError.message}`);
  }

  // Owner membership is idempotent.
  const { error: memberError } = await supabaseAdmin.from("company_members")
    .upsert({ company_id: companyId, user_id: userId, role: "owner" }, { onConflict: "company_id,user_id" });
  if (memberError) throw new Error(`Could not link owner membership: ${memberError.message}`);

  const { error: entitlementError } = await supabaseAdmin.from("billing_entitlements").upsert({
    company_id: companyId, environment: event.environment, external_company_id: event.company.external_company_id,
    external_user_id: event.customer.external_user_id ?? null, external_customer_id: event.subscription.customer_id ?? null,
    external_subscription_id: event.subscription.id, product_key: event.subscription.product_key, product_area: "crm",
    status: event.subscription.status, seat_limit: seatLimit(event.subscription.extra_seats),
    agents: event.subscription.agents, jackie: event.subscription.jackie, billing_cycle: event.subscription.billing_cycle,
    current_period_end: event.subscription.current_period_end ?? null, owner_email: event.customer.email,
    updated_at: new Date().toISOString(), ...source,
  }, { onConflict: "external_subscription_id,environment" });
  if (entitlementError) throw new Error(`Could not save CRM entitlement: ${entitlementError.message}`);

  // Only signed live proof activates the separate add-on; Jackie/Core do not.
  if (event.environment === "live") {
    const addon = event.subscription.first_on_door;
    if (addon) {
      const { error } = await supabaseAdmin.from("first_on_door_entitlements").upsert({
        company_id: companyId, subscription_reference: event.subscription.id,
        environment: "live", payment_verified: addon.payment_verified,
        stripe_price_id: addon.stripe_price_id, stripe_invoice_id: addon.stripe_invoice_id,
        verified_at: new Date().toISOString(), valid_until: addon.paid_through,
        active: hasPaidFirstOnDoor(event),
        tier: addon.tier ?? "unverified",
      }, { onConflict: "company_id" });
      if (error) throw new Error("Could not record verified premium entitlement");
    } else {
      const { error } = await supabaseAdmin.from("first_on_door_entitlements").update({ active: false })
        .eq("company_id", companyId).eq("subscription_reference", event.subscription.id);
      if (error) throw new Error("Could not revoke absent premium entitlement");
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

        let raw: unknown;
        try { raw = JSON.parse(body); } catch { return Response.json({ received: false, error: "invalid_json" }, { status: 400 }); }
        const parsed = billingEventSchema.safeParse(raw);
        if (!parsed.success) return Response.json({ received: false, error: "invalid_payload" }, { status: 400 });
        const event = parsed.data;

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: claims, error: claimError } = await supabaseAdmin.rpc("claim_billing_event", {
          p_event_id: event.event_id,
          p_environment: event.environment,
          p_kind: event.kind,
          p_payload: event,
          p_occurred_at: event.occurred_at,
        });
        if (claimError) {
          console.error("Billing bridge event claim failed:", claimError.message);
          return Response.json({ received: false, error: "event_claim_failed" }, { status: 500 });
        }
        const claim = claims?.[0];
        if (!claim) return Response.json({ received: false, error: "event_claim_failed" }, { status: 500 });
        if (claim.outcome === "duplicate") return Response.json({ received: true, duplicate: true });
        if (claim.outcome === "in_progress") return Response.json({ received: false, error: "event_in_progress" }, { status: 409 });

        try {
          const result = await provision(event, claim.company_id ?? undefined);
          const { error: completeError } = await supabaseAdmin.rpc("complete_billing_event", {
            p_event_id: event.event_id,
            ...(result.companyId ? { p_company_id: result.companyId } : {}),
          });
          if (completeError) throw new Error(`Could not complete activation event: ${completeError.message}`);
          return Response.json({
            received: true, ...result,
            live_access: mapProduct(event.subscription.product_key) === "crm" && isLiveEntitlement(event.environment, event.subscription.status, event.subscription.current_period_end),
            access_now: hasAccess(event.subscription.status, event.subscription.current_period_end),
          });
        } catch (e) {
          const message = e instanceof Error ? e.message : "Unknown provisioning error";
          const { error: failureError } = await supabaseAdmin.rpc("fail_billing_event", {
            p_event_id: event.event_id,
            p_error: message,
          });
          if (failureError) console.error("Billing bridge failure state could not be saved:", failureError.message);
          console.error("Billing bridge provisioning failed:", message);
          return Response.json({ received: false, error: "provisioning_failed" }, { status: 500 });
        }
      },
    },
  },
});
