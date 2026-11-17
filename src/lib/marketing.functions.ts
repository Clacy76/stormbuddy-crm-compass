// Marketing Center server functions. Every function requires sign-in and the
// company 'campaigns' permission, checked server-side via has_perm — the
// browser role picker is display-only and never grants access.
import { createServerFn } from "@tanstack/react-start";
import { isSampleRecord } from "./crm-seed-filter";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  buildAudience, canTransition, creditCovers, quoteCampaign, recipientKey,
  type CampaignStatus, type MarketingSettings,
} from "./marketing";
import { COMMERCIAL_TERMS_VERSION, reconcileCampaign } from "./commercial-terms";
import { getProviderConfig, renderCampaignHtml, sendCampaignEmail } from "./marketing-mail.server";

type Ctx = { supabase: any; userId: string };

async function requireCampaigns(ctx: Ctx, companyId: string, level: "view" | "edit"): Promise<void> {
  const { data: ok } = await ctx.supabase.rpc("has_perm", { _company: companyId, _area: "campaigns", _action: level });
  if (!ok) throw new Error("Not allowed: marketing is limited to the owner and authorized marketing roles");
}

async function logEvent(ctx: Ctx, companyId: string, action: string, entity?: string, entityId?: string | null, detail: Record<string, unknown> = {}) {
  await ctx.supabase.from("marketing_events").insert({
    company_id: companyId, actor: ctx.userId, action, entity, entity_id: entityId, detail,
  });
}

function readSettings(row: any): MarketingSettings {
  return {
    rateCentsPerRecipient: row?.rate_cents_per_recipient ?? null,
    minimumCents: row?.minimum_cents ?? null,
    monthlyCapCents: row?.monthly_cap_cents ?? null,
  };
}

/** Whole Marketing Center state in one call. Never returns secrets. */
export const getMarketingState = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string }) => d)
  .handler(async ({ data, context }) => {
    const ctx = context as unknown as Ctx;
    await requireCampaigns(ctx, data.companyId, "view");
    const s = ctx.supabase;
    const [brand, content, campaigns, credits, settingsRow, suppressions, websites] = await Promise.all([
      s.from("marketing_brand").select("*").eq("company_id", data.companyId).maybeSingle(),
      s.from("marketing_content").select("*").eq("company_id", data.companyId).order("created_at", { ascending: false }),
      s.from("marketing_campaigns").select("*").eq("company_id", data.companyId).order("created_at", { ascending: false }),
      s.from("campaign_credits").select("id, recipients_total, recipients_used, price_cents, status, environment, created_at").eq("company_id", data.companyId),
      s.from("marketing_settings").select("*").eq("id", 1).maybeSingle(),
      s.from("marketing_suppressions").select("email, source, since").eq("company_id", data.companyId),
      s.from("website_requests").select("*").eq("company_id", data.companyId).order("created_at", { ascending: false }),
    ]);
    const settings = readSettings(settingsRow.data);
    const activeCredits = (credits.data ?? []).filter((c: any) => c.status === "active");
    return {
      brand: brand.data ?? null,
      content: content.data ?? [],
      campaigns: campaigns.data ?? [],
      credits: credits.data ?? [],
      creditBalance: activeCredits.reduce((n: number, c: any) => n + Math.max(0, c.recipients_total - c.recipients_used), 0),
      pricingConfigured: !!(settings.rateCentsPerRecipient && settings.rateCentsPerRecipient > 0),
      settings,
      providerConfigured: !!getProviderConfig(),
      suppressions: suppressions.data ?? [],
      websiteRequests: websites.data ?? [],
    };
  });

export const saveBrand = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; brand: Record<string, string | null> }) => d)
  .handler(async ({ data, context }) => {
    const ctx = context as unknown as Ctx;
    await requireCampaigns(ctx, data.companyId, "edit");
    const b = data.brand;
    const { error } = await ctx.supabase.from("marketing_brand").upsert({
      company_id: data.companyId,
      from_name: b["from_name"]?.slice(0, 120) || null,
      reply_to: b["reply_to"]?.slice(0, 200) || null,
      postal_address: b["postal_address"]?.slice(0, 500) || null,
      website_url: b["website_url"]?.slice(0, 300) || null,
      logo_url: b["logo_url"]?.slice(0, 500) || null,
      brand_color: b["brand_color"]?.slice(0, 20) || null,
      tone: b["tone"]?.slice(0, 200) || null,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(error.message);
    await logEvent(ctx, data.companyId, "brand_saved", "marketing_brand", data.companyId);
    return { ok: true };
  });

export const saveContentDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; id?: string; kind: string; title: string; body: string; scheduledFor?: string | null; status?: string; source?: string }) => d)
  .handler(async ({ data, context }) => {
    const ctx = context as unknown as Ctx;
    await requireCampaigns(ctx, data.companyId, "edit");
    const row = {
      company_id: data.companyId,
      kind: data.kind,
      title: data.title.slice(0, 200),
      body: data.body.slice(0, 20000),
      scheduled_for: data.scheduledFor || null,
      // Approval is a separate version-specific reviewed action, enforced by DB trigger.
      status: data.status === "archived" ? "archived" : "draft",
      source: data.source === "stormy" || data.source === "job_photo" ? data.source : "manual",
      created_by: ctx.userId,
      updated_at: new Date().toISOString(),
    };
    const q = data.id
      ? ctx.supabase.from("marketing_content").update(row).eq("id", data.id).eq("company_id", data.companyId)
      : ctx.supabase.from("marketing_content").insert(row);
    const { error } = await q;
    if (error) throw new Error(error.message);
    await logEvent(ctx, data.companyId, "content_saved", "marketing_content", data.id ?? null);
    return { ok: true };
  });

/**
 * Audience preview: real deduplicated recipient count for a segment, with
 * exclusion reasons. Reads only CRM records the user is allowed to see (RLS).
 */
export const audiencePreview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; segment: string }) => d)
  .handler(async ({ data, context }) => {
    const ctx = context as unknown as Ctx;
    await requireCampaigns(ctx, data.companyId, "view");
    const kinds = data.segment === "leads" ? ["leads"] : data.segment === "customers" ? ["customers"] : ["leads", "customers"];
    const { data: records } = await ctx.supabase
      .from("crm_records")
      .select("rec_id, kind, data")
      .eq("company_id", data.companyId)
      .in("kind", kinds)
      .limit(5000);
    const crmContacts = (records ?? []).filter((r: any) => !isSampleRecord(r.kind, r.data)).map((r: any) => ({
      id: r.rec_id ?? null,
      email: r.data?.email ?? null,
      name: r.data?.name ?? null,
    }));
    const { data: imported } = await ctx.supabase.from("marketing_contacts").select("email, name").eq("company_id", data.companyId);
    const contacts = [...crmContacts, ...(imported ?? []).map((c: any) => ({ id: null, email: c.email, name: c.name }))];
    const { data: sup } = await ctx.supabase.from("marketing_suppressions").select("email").eq("company_id", data.companyId);
    const audience = buildAudience(contacts, new Set((sup ?? []).map((x: any) => x.email)));
    const excludedCounts: Record<string, number> = {};
    for (const e of audience.excluded) excludedCounts[e.reason] = (excludedCounts[e.reason] ?? 0) + 1;
    return { count: audience.recipients.length, excludedCounts, sample: audience.recipients.slice(0, 5) };
  });

export const quoteCampaignPrice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; recipientCount: number }) => d)
  .handler(async ({ data, context }) => {
    const ctx = context as unknown as Ctx;
    await requireCampaigns(ctx, data.companyId, "view");
    const { data: row } = await ctx.supabase.from("marketing_settings").select("*").eq("id", 1).maybeSingle();
    return quoteCampaign(Math.floor(data.recipientCount), readSettings(row));
  });

export const saveCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; id?: string; name: string; subject: string; body: string; segment: string; recipientCount: number }) => d)
  .handler(async ({ data, context }) => {
    const ctx = context as unknown as Ctx;
    await requireCampaigns(ctx, data.companyId, "edit");
    const { data: settingsRow } = await ctx.supabase.from("marketing_settings").select("*").eq("id", 1).maybeSingle();
    const settings = readSettings(settingsRow);
    const quote = quoteCampaign(Math.floor(data.recipientCount), settings);
    const row = {
      company_id: data.companyId,
      name: data.name.slice(0, 200),
      subject: data.subject.slice(0, 300),
      body: data.body.slice(0, 50000),
      segment: data.segment,
      recipient_count: Math.floor(data.recipientCount),
      // Lock the rate at quote time: later rate changes never apply retroactively.
      rate_snapshot: {
        version: COMMERCIAL_TERMS_VERSION,
        rate_cents_per_recipient: settings.rateCentsPerRecipient,
        minimum_cents: settings.minimumCents,
        quoted_price_cents: quote.ok ? quote.priceCents : null,
        quoted_at: new Date().toISOString(),
      },
      updated_at: new Date().toISOString(),
    };
    if (data.id) {
      // Only draft campaigns may be edited — anything past draft is locked.
      const { data: existing } = await ctx.supabase.from("marketing_campaigns").select("status").eq("id", data.id).eq("company_id", data.companyId).maybeSingle();
      if (!existing || existing.status !== "draft") throw new Error("Only draft campaigns can be edited");
      const { error } = await ctx.supabase.from("marketing_campaigns").update(row).eq("id", data.id).eq("company_id", data.companyId);
      if (error) throw new Error(error.message);
      return { id: data.id };
    }
    const { data: inserted, error } = await ctx.supabase.from("marketing_campaigns").insert({ ...row, created_by: ctx.userId }).select("id").single();
    if (error) throw new Error(error.message);
    await logEvent(ctx, data.companyId, "campaign_created", "marketing_campaigns", inserted.id);
    return { id: inserted.id as string };
  });

/**
 * Start Stripe checkout for a campaign credit sized to the exact deduplicated
 * recipient count. Returns { error } instead of throwing so the real Stripe or
 * configuration message reaches the user. No charge happens until the user
 * completes checkout, and the credit activates only via the signed webhook.
 */
export const startCampaignCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; campaignId: string; recipientCount: number; env: "sandbox" | "live" }) => d)
  .handler(async ({ data, context }) => { await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "startCampaignCheckout", data.companyId);
    const {assertWebPurchase}=await import('./native-payments.server');assertWebPurchase();
    const ctx = context as unknown as Ctx;
    await requireCampaigns(ctx, data.companyId, "edit");
    const { data: row } = await ctx.supabase.from("marketing_settings").select("*").eq("id", 1).maybeSingle();
    const quote = quoteCampaign(Math.floor(data.recipientCount), readSettings(row));
    if (!quote.ok) {
      return { error: quote.reason === "unconfigured"
        ? "Campaign pricing is not configured yet. The platform admin must set per-recipient rates before checkout is available."
        : quote.reason === "no_recipients" ? "This audience has no eligible recipients." : "This campaign exceeds the monthly spending cap." };
    }
    try {
      const { data: campaign, error: campaignError } = await ctx.supabase.from("marketing_campaigns")
        .select("id, status, recipient_count, updated_at").eq("id", data.campaignId).eq("company_id", data.companyId).maybeSingle();
      if (campaignError) return { error: campaignError.message };
      if (!campaign || !["draft", "quoted"].includes(campaign.status) || campaign.recipient_count !== data.recipientCount) {
        return { error: "Campaign audience or status changed. Preview and save the exact audience again before checkout." };
      }
      const { data: lockedCampaign, error: lockError } = await ctx.supabase.from("marketing_campaigns").update({
        status: campaign.status === "draft" ? "quoted" : campaign.status,
        price_cents: quote.priceCents,
        updated_at: new Date().toISOString(),
      }).eq("id", data.campaignId).eq("company_id", data.companyId).eq("status", campaign.status).eq("updated_at", campaign.updated_at).select("id").maybeSingle();
      if (lockError) return { error: lockError.message };
      if (!lockedCampaign) return { error: "Campaign changed during checkout. Review the latest quote before retrying." };
      const { createStripeClient, getStripeErrorMessage } = await import("./stripe.server");
      const stripe = createStripeClient(data.env);
      const { data: auth } = await ctx.supabase.auth.getUser();
      const { resolveOrCreateCustomer } = await import("./payments.functions");
      const customer = await resolveOrCreateCustomer(stripe, { userId: ctx.userId, email: auth.user?.email ?? undefined });
      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        customer,
        ui_mode: "embedded_page",
        return_url: "https://newlook.stormbuddy.co/dashboard/marketing?checkout=complete&session_id={CHECKOUT_SESSION_ID}",
        line_items: [{
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: quote.priceCents,
            product_data: { name: `Email campaign credit — ${data.recipientCount} recipients` },
          },
        }],
        metadata: {
          kind: "marketing_credits",
          userId: ctx.userId,
          companyId: data.companyId,
          campaignId: data.campaignId,
          recipients: String(Math.floor(data.recipientCount)),
          priceCents: String(quote.priceCents),
        },
      });
      if (!session.client_secret) return { error: "Stripe did not return a checkout form" };
      await logEvent(ctx, data.companyId, "checkout_started", "marketing_campaigns", data.campaignId, { priceCents: quote.priceCents, env: data.env });
      return { clientSecret: session.client_secret, priceCents: quote.priceCents };
    } catch (e) {
      const { getStripeErrorMessage } = await import("./stripe.server");
      return { error: getStripeErrorMessage(e) };
    }
  });

export const scheduleCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; campaignId: string; scheduledAt: string | null }) => d)
  .handler(async ({ data, context }) => { await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "scheduleCampaign", data.companyId);
    const ctx = context as unknown as Ctx;
    await requireCampaigns(ctx, data.companyId, "edit");
    const { data: c } = await ctx.supabase.from("marketing_campaigns").select("status").eq("id", data.campaignId).eq("company_id", data.companyId).maybeSingle();
    if (!c || !canTransition(c.status as CampaignStatus, "scheduled")) throw new Error("Only a paid campaign can be scheduled");
    const { error } = await ctx.supabase.from("marketing_campaigns").update({ status: "scheduled", scheduled_at: data.scheduledAt, updated_at: new Date().toISOString() }).eq("id", data.campaignId);
    if (error) throw new Error(error.message);
    await logEvent(ctx, data.companyId, "campaign_scheduled", "marketing_campaigns", data.campaignId, { scheduledAt: data.scheduledAt });
    return { ok: true };
  });

/** Cancel a draft/quoted/paid/scheduled campaign. Unsent deliveries stop; unused credit stays on the account. */
export const cancelCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; campaignId: string }) => d)
  .handler(async ({ data, context }) => {
    const ctx = context as unknown as Ctx;
    await requireCampaigns(ctx, data.companyId, "edit");
    const { data: c } = await ctx.supabase.from("marketing_campaigns").select("status").eq("id", data.campaignId).eq("company_id", data.companyId).maybeSingle();
    if (!c || !canTransition(c.status as CampaignStatus, "canceled")) throw new Error("This campaign can no longer be canceled");
    await ctx.supabase.from("campaign_recipients").update({ status: "canceled", reason: "campaign_canceled" }).eq("campaign_id", data.campaignId).eq("status", "queued");
    const { error } = await ctx.supabase.from("marketing_campaigns").update({ status: "canceled", updated_at: new Date().toISOString() }).eq("id", data.campaignId);
    if (error) throw new Error(error.message);
    await logEvent(ctx, data.companyId, "campaign_canceled", "marketing_campaigns", data.campaignId);
    return { ok: true };
  });

/**
 * Final review & send. Requires: paid/active credit covering the full deduped
 * audience, a configured provider, and a valid status transition. Recipients
 * are inserted with unique idempotency keys first, so a retry never
 * double-sends. Suppressions are rechecked at send time.
 */
export const confirmAndSendCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; campaignId: string; confirm: boolean }) => d)
  .handler(async ({ data, context }) => { await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "confirmAndSendCampaign", data.companyId);
    const ctx = context as unknown as Ctx;
    await requireCampaigns(ctx, data.companyId, "edit");
    if (!data.confirm) throw new Error("Final confirmation is required before sending");

    const cfg = getProviderConfig();
    if (!cfg) return { error: "The bulk email provider is not configured yet. Setup is required before any campaign can send — no emails were sent." };

    const { data: c } = await ctx.supabase.from("marketing_campaigns").select("*").eq("id", data.campaignId).eq("company_id", data.companyId).maybeSingle();
    if (!c) throw new Error("Campaign not found");
    if (!canTransition(c.status as CampaignStatus, "sending")) throw new Error(`A ${c.status} campaign cannot be sent`);

    const kinds = c.segment === "leads" ? ["leads"] : c.segment === "customers" ? ["customers"] : ["leads", "customers"];
    const { data: rawRecords } = await ctx.supabase.from("crm_records").select("rec_id, kind, data").eq("company_id", data.companyId).in("kind", kinds).limit(5000);
    // Built-in sample people (example.com addresses) are never part of a real audience.
    const records = (rawRecords ?? []).filter((r: any) => !isSampleRecord(r.kind, r.data));
    const { data: imported } = await ctx.supabase.from("marketing_contacts").select("email, name").eq("company_id", data.companyId);
    const { data: sup } = await ctx.supabase.from("marketing_suppressions").select("email").eq("company_id", data.companyId);
    const audience = buildAudience(
      [
        ...(records ?? []).map((r: any) => ({ id: r.rec_id ?? null, email: r.data?.email ?? null, name: r.data?.name ?? null })),
        ...(imported ?? []).map((x: any) => ({ id: null, email: x.email, name: x.name })),
      ],
      new Set((sup ?? []).map((x: any) => x.email)),
    );
    if (audience.recipients.length === 0) return { error: "No eligible recipients after removing duplicates and unsubscribes." };

    // Debit credit atomically: only one concurrent send can win this update.
    const { data: credits } = await ctx.supabase.from("campaign_credits").select("*").eq("company_id", data.companyId).eq("status", "active").order("created_at");
    const credit = (credits ?? []).find((x: any) => creditCovers({ recipientsTotal: x.recipients_total, recipientsUsed: x.recipients_used, status: x.status }, audience.recipients.length));
    if (!credit) return { error: "No active campaign credit covers this audience. Purchase a credit first — no emails were sent." };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: debited } = await supabaseAdmin
      .from("campaign_credits")
      .update({ recipients_used: credit.recipients_used + audience.recipients.length, updated_at: new Date().toISOString() })
      .eq("id", credit.id)
      .eq("recipients_used", credit.recipients_used) // optimistic lock: loses the race → no double debit
      .select("id");
    if (!debited || debited.length === 0) return { error: "Credit changed while sending was confirmed. Please review and try again — no emails were sent." };

    await ctx.supabase.from("marketing_campaigns").update({ status: "sending", credit_id: credit.id, updated_at: new Date().toISOString() }).eq("id", data.campaignId);

    const rows = audience.recipients.map((r) => ({
      campaign_id: data.campaignId,
      company_id: data.companyId,
      email: r.email,
      name: r.name,
      lead_id: r.id,
      idempotency_key: recipientKey(data.campaignId, r.email),
    }));
    await supabaseAdmin.from("campaign_recipients").upsert(rows, { onConflict: "idempotency_key", ignoreDuplicates: true });

    const { data: brand } = await ctx.supabase.from("marketing_brand").select("*").eq("company_id", data.companyId).maybeSingle();
    const html = renderCampaignHtml({
      brandName: brand?.from_name || "Your roofing company",
      brandColor: brand?.brand_color,
      postalAddress: brand?.postal_address,
      body: c.body,
      unsubscribeUrl: `https://newlook.stormbuddy.co/dashboard/marketing`, // provider-managed unsubscribe replaces this when configured
    });

    let sent = 0, failed = 0;
    for (const r of audience.recipients) {
      const result = await sendCampaignEmail(cfg, {
        to: r.email, toName: r.name, subject: c.subject, html,
        replyTo: brand?.reply_to, idempotencyKey: recipientKey(data.campaignId, r.email),
      });
      if (result.sent) {
        sent++;
        await supabaseAdmin.from("campaign_recipients").update({ status: "sent", sent_at: new Date().toISOString() }).eq("idempotency_key", recipientKey(data.campaignId, r.email));
      } else {
        failed++;
        await supabaseAdmin.from("campaign_recipients").update({ status: "failed", reason: result.reason }).eq("idempotency_key", recipientKey(data.campaignId, r.email));
        if (result.reason === "rate_limited") await new Promise((res) => setTimeout(res, 60_000));
      }
    }
    const finalStatus = failed > 0 && sent === 0 ? "failed" : "sent";

    // Reconcile the reserved credit against actual provider-accepted sends:
    // full release if nothing was accepted, otherwise the disclosed $5 minimum
    // (500-recipient equivalent) stays and the unsent remainder is released.
    const rec = reconcileCampaign(audience.recipients.length, sent, true);
    if (rec.releasedRecipients > 0) {
      const { data: fresh } = await supabaseAdmin.from("campaign_credits").select("recipients_used").eq("id", credit.id).single();
      if (fresh) {
        await supabaseAdmin.from("campaign_credits")
          .update({ recipients_used: Math.max(0, fresh.recipients_used - rec.releasedRecipients), updated_at: new Date().toISOString() })
          .eq("id", credit.id);
      }
    }
    await supabaseAdmin.from("marketing_campaigns").update({
      status: finalStatus, sent_at: new Date().toISOString(), updated_at: new Date().toISOString(),
      actual_sent: sent, reconciled_at: new Date().toISOString(),
    }).eq("id", data.campaignId);
    await logEvent(ctx, data.companyId, "campaign_sent", "marketing_campaigns", data.campaignId, {
      sent, failed, releasedRecipients: rec.releasedRecipients, chargedRecipients: rec.chargedRecipients, termsVersion: COMMERCIAL_TERMS_VERSION,
    });
    return { ok: true, sent, failed, releasedRecipients: rec.releasedRecipients };
  });

/**
 * Import contacts with an explicit permission attestation. Purchased or
 * scraped lists are not allowed: the signer attests every person gave
 * permission to receive marketing email. Duplicates are skipped.
 */
export const importContacts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; contacts: { email: string; name?: string | undefined }[]; attested: boolean }) => d)
  .handler(async ({ data, context }) => { await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "importContacts", data.companyId);
    const ctx = context as unknown as Ctx;
    await requireCampaigns(ctx, data.companyId, "edit");
    if (!data.attested) throw new Error("You must confirm every imported person gave permission to receive your marketing emails");
    const audience = buildAudience(data.contacts.slice(0, 5000).map((c) => ({ email: c.email, name: c.name ?? null })), new Set());
    if (audience.recipients.length === 0) return { imported: 0, skipped: audience.excluded.length };
    const rows = audience.recipients.map((r) => ({
      company_id: data.companyId, email: r.email, name: r.name, attested_by: ctx.userId,
    }));
    const { error } = await ctx.supabase.from("marketing_contacts").upsert(rows, { onConflict: "company_id,email", ignoreDuplicates: true });
    if (error) throw new Error(error.message);
    await logEvent(ctx, data.companyId, "contacts_imported", "marketing_contacts", null, { count: audience.recipients.length });
    return { imported: audience.recipients.length, skipped: audience.excluded.length };
  });

const WEBSITE_KINDS = ["connect", "build", "website_review", "new_site", "rebuild", "connect_existing", "update"] as const;

/** Buddy Build requests for one company — the CRM-side fulfillment workflow. */
export const getWebsiteRequests = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string }) => d)
  .handler(async ({ data, context }) => {
    const ctx = context as unknown as Ctx;
    await requireCampaigns(ctx, data.companyId, "view");
    const { data: rows } = await ctx.supabase
      .from("website_requests")
      .select("*")
      .eq("company_id", data.companyId)
      .order("created_at", { ascending: false });
    return { requests: rows ?? [] };
  });

export const createWebsiteRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; kind: string; domain?: string | undefined; services?: string | undefined; serviceAreas?: string | undefined; leadRouting?: string | undefined; migrationNotes?: string | undefined; updateDetails?: string | undefined; galleryUrls?: string[] | undefined; packageId?: string | undefined }) => d)
  .handler(async ({ data, context }) => { await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "createWebsiteRequest", data.companyId);
    const ctx = context as unknown as Ctx;
    await requireCampaigns(ctx, data.companyId, "edit");
    if (!WEBSITE_KINDS.includes(data.kind as (typeof WEBSITE_KINDS)[number])) throw new Error("Unknown request type");
    const { data: inserted, error } = await ctx.supabase.from("website_requests").insert({
      company_id: data.companyId,
      kind: data.kind,
      domain: data.domain?.slice(0, 200) || null,
      services: data.services?.slice(0, 5000) || null,
      service_areas: data.serviceAreas?.slice(0, 2000) || null,
      lead_routing: data.leadRouting?.slice(0, 2000) || null,
      migration_notes: data.migrationNotes?.slice(0, 5000) || null,
      update_details: data.updateDetails?.slice(0, 5000) || null,
      gallery_urls: (data.galleryUrls ?? []).slice(0, 20).map((u) => u.slice(0, 500)),
      package: data.packageId || null,
      created_by: ctx.userId,
    }).select("id").single();
    if (error) throw new Error(error.message);
    await logEvent(ctx, data.companyId, "website_requested", "website_requests", inserted.id, { kind: data.kind });
    return { id: inserted.id as string };
  });

/** Withdraw a request that hasn't entered fulfillment yet. */
export const cancelWebsiteRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; requestId: string }) => d)
  .handler(async ({ data, context }) => {
    const ctx = context as unknown as Ctx;
    await requireCampaigns(ctx, data.companyId, "edit");
    const { data: r } = await ctx.supabase.from("website_requests").select("status").eq("id", data.requestId).eq("company_id", data.companyId).maybeSingle();
    if (!r || r.status !== "new") throw new Error("Only a request that hasn't started can be withdrawn");
    const { error } = await ctx.supabase.from("website_requests").update({ status: "canceled", updated_at: new Date().toISOString() }).eq("id", data.requestId);
    if (error) throw new Error(error.message);
    await logEvent(ctx, data.companyId, "website_request_canceled", "website_requests", data.requestId);
    return { ok: true };
  });
