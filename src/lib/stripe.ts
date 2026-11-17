import { loadStripe, type Stripe } from "@stripe/stripe-js";

type StripeEnv = "sandbox" | "live";

const clientToken = import.meta.env["VITE_PAYMENTS_CLIENT_TOKEN"] as string | undefined;

export type PaymentsConfiguration = StripeEnv | "unconfigured" | "invalid";
export function paymentsConfiguration(token: string | undefined): PaymentsConfiguration {
  if (!token) return "unconfigured";
  if (token.startsWith("pk_test_")) return "sandbox";
  if (token.startsWith("pk_live_")) return "live";
  return "invalid";
}

function paymentsEnvironment(): StripeEnv {
  const configuration = paymentsConfiguration(clientToken);
  if (configuration === "sandbox" || configuration === "live") return configuration;
  throw new Error(configuration === "invalid" ? "The payments publishable key is not recognized. Check the Payments configuration; no checkout was started." : "Payments are not configured for this build. The owner must complete the Stripe sandbox connection and billing approval; no checkout was started.");
}

let stripePromise: Promise<Stripe | null> | null = null;

export function getStripe(): Promise<Stripe | null> {
  if (!stripePromise) {
    paymentsEnvironment();
    stripePromise = loadStripe(clientToken as string);
  }
  return stripePromise;
}

export function getStripeEnvironment(): StripeEnv {
  return paymentsEnvironment();
}
