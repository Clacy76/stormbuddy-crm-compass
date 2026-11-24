import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendGmailOnce as sendUsingStore } from "./gmail-outbox.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const store = vi.hoisted(() => ({ rows: [] as Array<Record<string, any>>, failSettlement: false }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: () => {
  const filters: Array<(r: Record<string, any>) => boolean> = [];
  let insert: Record<string, any> | null = null, update: Record<string, any> | null = null;
  const matches = () => store.rows.filter((r) => filters.every((f) => f(r)));
  const q: any = {
    select: () => q,
    eq: (k: string, v: unknown) => { filters.push((r) => r[k] === v); return q; },
    in: (k: string, v: unknown[]) => { filters.push((r) => v.includes(r[k])); return q; },
    insert: (r: Record<string, unknown>) => { insert = r; return q; },
    update: (r: Record<string, unknown>) => { update = r; return q; },
    maybeSingle: async () => ({ data: matches()[0] ?? null, error: null }),
    single: async () => {
      if (!insert) throw new Error("missing insertion");
      if (store.rows.some((r) => (r['user_id'] === insert?.['user_id'] && r['idempotency_key'] === insert?.['idempotency_key']) || (r['company_id'] === insert?.['company_id'] && r['user_id'] === insert?.['user_id'] && r['content_hash'] === insert?.['content_hash'] && ['sending','accepted','unconfirmed'].includes(r['outcome'])))) return { data: null, error: { code: "23505" } };
      const row = { id: `row-${store.rows.length}`, outcome: "sending", error_message: null, provider_message_id: null, ...insert }; store.rows.push(row); return { data: row, error: null };
    },
    then: (resolve: (v: unknown) => unknown) => { if (update && !store.failSettlement) matches().forEach((r) => Object.assign(r, update)); return Promise.resolve({ error: store.failSettlement ? { message: "unavailable" } : null }).then(resolve); },
  }; return q;
} } }));

const base = { userId: "sender-a", companyId: "company-a", email: "roofer@example.com", key: "confirm-000000000001", message: { to: ["buyer@example.com"], subject: "Estimate", text: "Review", attachments: [{ name: "estimate.pdf", type: "application/pdf", base64: "JVBERi0=" }] } };
const sendGmailOnce = (input: Parameters<typeof sendUsingStore>[0], provider: Parameters<typeof sendUsingStore>[1]) => sendUsingStore(input, provider, supabaseAdmin);
beforeEach(async () => {
  store.rows.length = 0; store.failSettlement = false;
  vi.stubGlobal("fetch", vi.fn(() => { throw new Error("No external network permitted in mock tests"); }));
  // Resolve Vitest's dynamic-import mock before exercising concurrent calls.
  await import("@/integrations/supabase/client.server");
});
afterEach(() => vi.unstubAllGlobals());
describe("one-attempt Gmail delivery provider contract", () => {
  it("sends once with exact MIME path and only reports provider acceptance", async () => {
    const provider = vi.fn(async (path: string, init: RequestInit) => { expect(path).toBe("/gmail/v1/users/me/messages/send"); expect(init.method).toBe("POST"); const payload = JSON.parse(String(init.body)); expect(Object.keys(payload)).toEqual(["raw"]); return Response.json({ id: "provider-1" }); });
    const first = await sendGmailOnce(base, provider); const repeat = await sendGmailOnce(base, provider);
    expect(first).toMatchObject({ ok: true, providerAccepted: true, outcome: "accepted" });
    expect(first).not.toHaveProperty("delivered"); expect(repeat.duplicate).toBe(true); expect(provider).toHaveBeenCalledTimes(1);
  });
  it("blocks fresh-key retries of identical content", async () => {
    const provider = vi.fn(async () => Response.json({ id: "one" }));
    await sendGmailOnce(base, provider); const result = await sendGmailOnce({ ...base, key: "confirm-000000000002" }, provider);
    expect(result.duplicate).toBe(true); expect(provider).toHaveBeenCalledTimes(1);
  });
  it("blocks concurrent double confirmation", async () => {
    const provider = vi.fn(async () => Response.json({ id: "one" }));
    await Promise.all([sendGmailOnce(base, provider), sendGmailOnce({ ...base, key: "confirm-000000000002" }, provider)]);
    expect(provider).toHaveBeenCalledTimes(1);
  });
  it.each(["timeout", "missing receipt", "provider 500"])("keeps %s unconfirmed and blocks another send", async (mode) => {
    const provider = vi.fn(async () => { if (mode === "timeout") throw new Error("network timeout"); return mode === "provider 500" ? new Response("failure", { status: 500 }) : Response.json({}); });
    const first = await sendGmailOnce(base, provider); const repeat = await sendGmailOnce({ ...base, key: "confirm-000000000002" }, provider);
    expect(first.outcome).toBe("unconfirmed"); expect(first.providerAccepted).toBe(false); expect(repeat.duplicate).toBe(true); expect(provider).toHaveBeenCalledTimes(1);
  });
  it("records definitive denial without pretending acceptance", async () => {
    const provider = vi.fn(async () => new Response("denied", { status: 403 }));
    const result = await sendGmailOnce(base, provider); expect(result.outcome).toBe("rejected"); expect(result.ok).toBe(false); expect(provider).toHaveBeenCalledTimes(1);
  });
  it("retains the reservation when saving the outcome fails", async () => {
    store.failSettlement = true;
    const provider = vi.fn(async () => Response.json({ id: "one" }));
    await sendGmailOnce(base, provider); const repeat = await sendGmailOnce({ ...base, key: "confirm-000000000002" }, provider);
    expect(repeat.outcome).toBe("sending"); expect(provider).toHaveBeenCalledTimes(1);
  });
  it("rejects reuse of a confirmation for a different company or content", async () => {
    const provider = vi.fn(async () => Response.json({ id: "one" })); await sendGmailOnce(base, provider);
    await expect(sendGmailOnce({ ...base, companyId: "company-b" }, provider)).rejects.toThrow(/another company/);
    await expect(sendGmailOnce({ ...base, message: { ...base.message, text: "different" } }, provider)).rejects.toThrow(/different content/);
    expect(provider).toHaveBeenCalledTimes(1);
  });
  it("does not treat another user's send as the current user's receipt", async () => {
    const provider = vi.fn(async () => Response.json({ id: "one" })); await sendGmailOnce(base, provider); await sendGmailOnce({ ...base, userId: "sender-b" }, provider);
    expect(provider).toHaveBeenCalledTimes(2); expect(store.rows).toHaveLength(2);
  });
});