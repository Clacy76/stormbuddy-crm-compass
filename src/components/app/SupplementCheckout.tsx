import { useState } from "react";
import { EmbeddedCheckoutProvider, EmbeddedCheckout } from "@stripe/react-stripe-js";
import { useServerFn } from "@tanstack/react-start";
import { CreditCard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getStripe, getStripeEnvironment } from "@/lib/stripe";
import { createSupplementCheckout } from "@/lib/payments.functions";
import {isNative} from '@/lib/mobile';

const token = import.meta.env["VITE_PAYMENTS_CLIENT_TOKEN"] as string | undefined;

export function SupplementCheckout({ supplementId, paid }: { supplementId: string; paid: boolean }) {
  const [open, setOpen] = useState(false);
  const start = useServerFn(createSupplementCheckout);
  if(isNative()&&!paid)return <p className="text-sm text-muted-foreground">Purchases are unavailable in this mobile app.</p>;
  if (paid) return <p className="text-xs font-semibold text-kpi-green">Paid. Thank you.</p>;
  if (!token) return <p className="text-xs text-destructive">Payments aren't live yet for this site.</p>;
  if (!open) return (
    <div className="space-y-1">
      {token.startsWith("pk_test_") && <p className="rounded bg-accent px-2 py-1 text-xs">Test mode: use card 4242 4242 4242 4242. No real money moves.</p>}
      <Button size="sm" className="w-full" onClick={() => setOpen(true)}><CreditCard className="h-4 w-4" /> Pay $125</Button>
    </div>
  );
  const fetchClientSecret = async () => {
    const url = `${window.location.origin}/dashboard/supplements?id=${supplementId}&paid=1`;
    const r = await start({ data: { supplementId, returnUrl: url, environment: getStripeEnvironment() } });
    if ("error" in r) throw new Error(r.error);
    return r.clientSecret;
  };
  return <div id="checkout"><EmbeddedCheckoutProvider stripe={getStripe()} options={{ fetchClientSecret }}><EmbeddedCheckout /></EmbeddedCheckoutProvider></div>;
}
