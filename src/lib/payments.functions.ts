import { createServerFn } from "@tanstack/react-start";
import type Stripe from "stripe";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { type StripeEnv, createStripeClient, getStripeErrorMessage } from "@/lib/stripe.server";

const SUPPLEMENT_PRICE_ID = "macy_supplement_once";

export async function resolveOrCreateCustomer(
  stripe: ReturnType<typeof createStripeClient>,
  options: { email?: string | undefined; userId?: string | undefined },
): Promise<string> {
  if (options.userId && !/^[a-zA-Z0-9_-]+$/.test(options.userId)) throw new Error("Invalid userId");
  if (options.userId) {
    const found = await stripe.customers.search({ query: `metadata['userId']:'${options.userId}'`, limit: 1 });
    if (found.data[0]) return found.data[0].id;
  }
  if (options.email) {
    const existing = await stripe.customers.list({ email: options.email, limit: 1 });
    const customer = existing.data[0];
    if (customer) {
      if (options.userId && customer.metadata?.["userId"] !== options.userId) {
        await stripe.customers.update(customer.id, { metadata: { ...customer.metadata, userId: options.userId } });
      }
      return customer.id;
    }
  }
  const created = await stripe.customers.create({
    ...(options.email && { email: options.email }),
    ...(options.userId && { metadata: { userId: options.userId } }),
  });
  return created.id;
}

/** Starts the $125 checkout for one supplement the caller can see. Price is fixed server-side. */
export const createSupplementCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { supplementId: string; returnUrl: string; environment: StripeEnv }) => {
    if (!/^[0-9a-f-]{36}$/i.test(d.supplementId)) throw new Error("Invalid supplement");
    if (d.environment !== "sandbox" && d.environment !== "live") throw new Error("Invalid environment");
    return d;
  })
  .handler(async ({ data, context }): Promise<{ clientSecret: string } | { error: string }> => {
    const {assertWebPurchase}=await import('./native-payments.server');assertWebPurchase();
    const returnUrl=new URL(data.returnUrl);
    if(returnUrl.origin!=='https://newlook.stormbuddy.co'||returnUrl.pathname!=='/dashboard/supplements')return {error:'Unsupported payment return URL'};
    const { data: sup } = await context.supabase.from("supplements").select("id, order_no, company_id, paid").eq("id", data.supplementId).maybeSingle();
    if (!sup) return { error: "Supplement not found" };
    await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "createSupplementCheckout", sup.company_id);
    if (sup.paid) return { error: "This supplement is already paid" };
    try {
      const { data: { user } } = await context.supabase.auth.getUser();
      const stripe = createStripeClient(data.environment);
      const prices = await stripe.prices.list({ lookup_keys: [SUPPLEMENT_PRICE_ID] });
      const price = prices.data[0];
      if (!price) return { error: "Supplement price not found" };
      const productId = typeof price.product === "string" ? price.product : price.product.id;
      const product = await stripe.products.retrieve(productId);
      const customer = await resolveOrCreateCustomer(stripe, { email: user?.email ?? undefined, userId: context.userId });
      const meta = { userId: context.userId, supplementId: sup.id, orderNo: sup.order_no, companyId: sup.company_id, managed_payments: "true" };
      const session = await stripe.checkout.sessions.create({
        line_items: [{ price: price.id, quantity: 1 }],
        mode: "payment",
        ui_mode: "embedded_page",
        return_url: data.returnUrl,
        customer,
        client_reference_id: sup.id,
        payment_intent_data: { description: `${product.name} · ${sup.order_no}`, metadata: meta },
        metadata: meta,
        managed_payments: { enabled: true },
      } as Stripe.Checkout.SessionCreateParams, { idempotencyKey: `sup-${sup.id}-${Math.floor(Date.now() / 600000)}` });
      return { clientSecret: session.client_secret ?? "" };
    } catch (e) {
      return { error: getStripeErrorMessage(e) };
    }
  });
