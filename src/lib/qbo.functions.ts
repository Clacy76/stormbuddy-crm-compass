// QuickBooks Online server functions. Every function requires sign-in and the
// company 'accounting' permission, checked server-side via has_perm — the browser
// role picker is display-only and never grants access.
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { QBO_SCOPES, QBO_URLS, buildInvoicePayload, dedupeKey, qboConfigured } from "./qbo";

type Ctx = { supabase: any; userId: string };

async function requireAccounting(ctx: Ctx, companyId: string, level: "view" | "edit"): Promise<void> {
  const { data: ok } = await ctx.supabase.rpc("has_perm", { _company: companyId, _perm: "accounting", _level: level });
  if (!ok) throw new Error("Not allowed: QuickBooks settings are limited to the owner and accounting admins");
}

/** Connection + configuration status. Never returns tokens. */
export const qboStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string }) => d)
  .handler(async ({ data, context }) => {
    const ctx = context as unknown as Ctx;
    await requireAccounting(ctx, data.companyId, "view");
    const { data: conn } = await ctx.supabase
      .from("qbo_connections")
      .select("realm_id, environment, status, sync_mode, sync_enabled, last_success_at, last_error, updated_at")
      .eq("company_id", data.companyId)
      .maybeSingle();
    const { count: queued } = await ctx.supabase
      .from("qbo_sync_queue")
      .select("id", { count: "exact", head: true })
      .eq("company_id", data.companyId)
      .in("status", ["queued", "running"]);
    const { count: failed } = await ctx.supabase
      .from("qbo_sync_queue")
      .select("id", { count: "exact", head: true })
      .eq("company_id", data.companyId)
      .eq("status", "failed");
    const { count: conflicts } = await ctx.supabase
      .from("qbo_conflicts")
      .select("id", { count: "exact", head: true })
      .eq("company_id", data.companyId)
      .eq("status", "open");
    return {
      configured: qboConfigured(process.env),
      connection: conn ?? null,
      queued: queued ?? 0,
      failed: failed ?? 0,
      openConflicts: conflicts ?? 0,
    };
  });

/** Starts OAuth: creates a single-use state and returns the Intuit authorize URL. */
export const qboStartConnect = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string }) => d)
  .handler(async ({ data, context }) => { await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "qboStartConnect", data.companyId);
    const ctx = context as unknown as Ctx;
    await requireAccounting(ctx, data.companyId, "edit");
    const cfg = qboConfigured(process.env);
    if (!cfg.configured) throw new Error(`QuickBooks is not configured on this server yet (missing: ${cfg.missing.join(", ")})`);
    const { data: state, error } = await ctx.supabase.rpc("qbo_create_oauth_state", { _company: data.companyId });
    if (error || !state) throw new Error(`Could not start the connection: ${error?.message ?? "unknown"}`);
    const environment = process.env["QBO_ENVIRONMENT"] === "production" ? "production" : "sandbox";
    const redirectUri = `${process.env["APP_ORIGIN"] ?? "https://newlook.stormbuddy.co"}/api/public/qbo/callback`;
    const url =
      `${QBO_URLS[environment].authorize}?client_id=${encodeURIComponent(process.env["QBO_CLIENT_ID"]!)}` +
      `&scope=${encodeURIComponent(QBO_SCOPES)}&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&response_type=code&state=${encodeURIComponent(state as string)}`;
    return { url };
  });

/** Lists current mappings + QBO-side choices pulled live (customers, items, accounts, tax codes). */
export const qboListMappings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string }) => d)
  .handler(async ({ data, context }) => {
    const ctx = context as unknown as Ctx;
    await requireAccounting(ctx, data.companyId, "view");
    const { data: mappings } = await ctx.supabase
      .from("qbo_mappings")
      .select("id, kind, local_key, qbo_id, qbo_name")
      .eq("company_id", data.companyId)
      .order("kind")
      .order("local_key");
    return { mappings: mappings ?? [] };
  });

/** Pulls the tenant's existing QBO customers/items/accounts/tax codes for mapping pickers. */
export const qboFetchRemoteLists = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string }) => d)
  .handler(async ({ data, context }) => { await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "qboFetchRemoteLists", data.companyId);
    const ctx = context as unknown as Ctx;
    await requireAccounting(ctx, data.companyId, "view");
    const server = await import("./qbo.server");
    const pick = (rows: Array<Record<string, unknown>>) =>
      rows.map((r) => ({ id: String(r["Id"] ?? ""), name: String(r["DisplayName"] ?? r["Name"] ?? "") })).filter((r) => r.id);
    const [customers, items, accounts, taxCodes] = await Promise.all([
      server.qboQuery(data.companyId, "SELECT Id, DisplayName FROM Customer WHERE Active = true MAXRESULTS 500").then(pick),
      server.qboQuery(data.companyId, "SELECT Id, Name FROM Item WHERE Active = true MAXRESULTS 500").then(pick),
      server.qboQuery(data.companyId, "SELECT Id, Name FROM Account WHERE Active = true MAXRESULTS 500").then(pick),
      server.qboQuery(data.companyId, "SELECT Id, Name FROM TaxCode WHERE Active = true MAXRESULTS 200").then(pick),
    ]);
    return { customers, items, accounts, taxCodes };
  });

export const qboSaveMapping = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; kind: "customer" | "item" | "account" | "tax_code"; localKey: string; qboId: string; qboName: string }) => d)
  .handler(async ({ data, context }) => {
    const ctx = context as unknown as Ctx;
    await requireAccounting(ctx, data.companyId, "edit");
    if (!data.localKey.trim() || !data.qboId.trim()) throw new Error("Pick both the local record and the QuickBooks match");
    const { error } = await ctx.supabase.from("qbo_mappings").upsert(
      { company_id: data.companyId, kind: data.kind, local_key: data.localKey.trim(), qbo_id: data.qboId.trim(), qbo_name: data.qboName.slice(0, 200), updated_at: new Date().toISOString() },
      { onConflict: "company_id,kind,local_key" },
    );
    if (error) throw new Error(`Could not save mapping: ${error.message}`);
    return { ok: true };
  });

export const qboDeleteMapping = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; id: string }) => d)
  .handler(async ({ data, context }) => {
    const ctx = context as unknown as Ctx;
    await requireAccounting(ctx, data.companyId, "edit");
    const { error } = await ctx.supabase.from("qbo_mappings").delete().eq("id", data.id).eq("company_id", data.companyId);
    if (error) throw new Error(`Could not remove mapping: ${error.message}`);
    return { ok: true };
  });

/**
 * Preview only already-queued exports. The durable Accounting ledger does not yet
 * enqueue its approved invoices, so invoice creation alone never sends data to QBO.
 */
export const qboPreviewSync = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string }) => d)
  .handler(async ({ data, context }) => { await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "qboPreviewSync", data.companyId);
    const ctx = context as unknown as Ctx;
    await requireAccounting(ctx, data.companyId, "view");
    const [{ count: mappings }, { count: queuedExports, error: queueError }] = await Promise.all([
      ctx.supabase.from("qbo_mappings").select("id", { count: "exact", head: true }).eq("company_id", data.companyId),
      ctx.supabase.from("qbo_sync_queue").select("id", { count: "exact", head: true }).eq("company_id", data.companyId).eq("direction", "export").eq("entity", "invoice").eq("status", "queued"),
    ]);
    if (queueError) throw new Error("Could not inspect the QuickBooks export queue");
    return {
      exportableInvoices: queuedExports ?? 0,
      note: queuedExports
        ? `${queuedExports} previously queued invoice export(s) can be reviewed and run. Creating an Accounting invoice does not enqueue it yet.`
        : "No invoice exports are queued. Durable Accounting invoices do not yet hand off to this queue, and QuickBooks payment/balance results do not yet write back to that ledger. Nothing was sent.",
      mappings: mappings ?? 0,
    };
  });

/**
 * Manual sync run: drains due queue rows for this company only. Export of an invoice
 * requires a mapped customer and mapped items; unmapped rows become conflicts, not guesses.
 */
export const qboRunSync = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string }) => d)
  .handler(async ({ data, context }) => { await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "qboRunSync", data.companyId);
    const ctx = context as unknown as Ctx;
    await requireAccounting(ctx, data.companyId, "edit");
    const server = await import("./qbo.server");
    const { data: conn } = await ctx.supabase
      .from("qbo_connections")
      .select("status, sync_enabled")
      .eq("company_id", data.companyId)
      .maybeSingle();
    if (!conn || conn.status !== "connected") throw new Error("QuickBooks is not connected for this company");
    if (!conn.sync_enabled) throw new Error("Sync is not enabled yet — preview the scope and enable it first");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows } = await supabaseAdmin
      .from("qbo_sync_queue")
      .select("id, direction, entity, local_id, dedupe_key, payload")
      .eq("company_id", data.companyId)
      .eq("status", "queued")
      .lte("next_retry_at", new Date().toISOString())
      .order("created_at")
      .limit(25);

    let done = 0;
    let failed = 0;
    for (const row of rows ?? []) {
      try {
        if (row.direction === "export" && row.entity === "invoice") {
          const created = await server.qboCreateInvoice(data.companyId, row.payload as Record<string, unknown>, row.dedupe_key as string);
          await server.settleQueueRow(row.id as string, data.companyId, { ok: true, qboId: String(created["Id"] ?? "") });
        } else if (row.direction === "import" && row.entity === "invoice") {
          // Canonical re-fetch of a QBO invoice (payment/balance reconciliation).
          await server.qboGetEntity(data.companyId, "invoice", row.local_id as string);
          await server.settleQueueRow(row.id as string, data.companyId, { ok: true });
        } else {
          await server.settleQueueRow(row.id as string, data.companyId, { ok: false, error: "unsupported_queue_entity" });
        }
        done += 1;
      } catch (e) {
        failed += 1;
        await server.settleQueueRow(row.id as string, data.companyId, { ok: false, error: e instanceof Error ? e.message : "unknown" });
      }
    }
    await supabaseAdmin
      .from("qbo_connections")
      .update({
        ...(failed === 0 ? { last_success_at: new Date().toISOString() } : {}),
        last_error: failed > 0 ? `${failed} item(s) failed — see queue` : null,
        updated_at: new Date().toISOString(),
      })
      .eq("company_id", data.companyId);
    await server.logEvent(data.companyId, "manual_sync", `${done} processed, ${failed} failed`, ctx.userId);
    return { done, failed };
  });

/** Enables/disables sync and picks manual vs automatic. Sync starts OFF; admin opts in after preview. */
export const qboSetSyncMode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; enabled: boolean; mode: "off" | "manual" | "auto" }) => d)
  .handler(async ({ data, context }) => { await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "qboSetSyncMode", data.companyId);
    const ctx = context as unknown as Ctx;
    await requireAccounting(ctx, data.companyId, "edit");
    const mode = data.enabled ? data.mode === "auto" ? "auto" : "manual" : "off";
    const { error } = await ctx.supabase
      .from("qbo_connections")
      .update({ sync_enabled: data.enabled, sync_mode: mode, updated_at: new Date().toISOString() })
      .eq("company_id", data.companyId);
    if (error) throw new Error(`Could not update sync settings: ${error.message}`);
    const server = await import("./qbo.server");
    await server.logEvent(data.companyId, "sync_mode_changed", `enabled=${data.enabled} mode=${mode}`, ctx.userId);
    return { ok: true, mode };
  });

export const qboListConflicts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string }) => d)
  .handler(async ({ data, context }) => {
    const ctx = context as unknown as Ctx;
    await requireAccounting(ctx, data.companyId, "view");
    const { data: conflicts } = await ctx.supabase
      .from("qbo_conflicts")
      .select("id, entity, local_id, qbo_id, reason, status, created_at")
      .eq("company_id", data.companyId)
      .order("created_at", { ascending: false })
      .limit(50);
    const { data: events } = await ctx.supabase
      .from("qbo_sync_events")
      .select("id, action, detail, created_at")
      .eq("company_id", data.companyId)
      .order("created_at", { ascending: false })
      .limit(25);
    return { conflicts: conflicts ?? [], events: events ?? [] };
  });

export const qboResolveConflict = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; id: string; resolution: "keep_local" | "keep_qbo" | "dismiss" }) => d)
  .handler(async ({ data, context }) => {
    const ctx = context as unknown as Ctx;
    await requireAccounting(ctx, data.companyId, "edit");
    const { error } = await ctx.supabase
      .from("qbo_conflicts")
      .update({ status: "resolved", resolution: data.resolution, resolved_by: ctx.userId, resolved_at: new Date().toISOString() })
      .eq("id", data.id)
      .eq("company_id", data.companyId)
      .eq("status", "open");
    if (error) throw new Error(`Could not resolve conflict: ${error.message}`);
    const server = await import("./qbo.server");
    await server.logEvent(data.companyId, "conflict_resolved", `${data.id}: ${data.resolution}`, ctx.userId);
    return { ok: true };
  });

/** Disconnect: revokes nothing at Intuit (no token needed) but wipes stored tokens and marks disconnected. */
export const qboDisconnect = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string }) => d)
  .handler(async ({ data, context }) => {
    const ctx = context as unknown as Ctx;
    await requireAccounting(ctx, data.companyId, "edit");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("qbo_connections")
      .update({
        status: "disconnected",
        sync_enabled: false,
        sync_mode: "off",
        access_token_enc: null,
        refresh_token_enc: null,
        access_expires_at: null,
        refresh_expires_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq("company_id", data.companyId);
    if (error) throw new Error(`Could not disconnect: ${error.message}`);
    const server = await import("./qbo.server");
    await server.logEvent(data.companyId, "disconnected", "Tokens removed; sync disabled", ctx.userId);
    return { ok: true };
  });

// Re-exported for the sync engine's invoice export path (kept here so the payload
// builder import graph stays client-safe).
export { buildInvoicePayload, dedupeKey };
