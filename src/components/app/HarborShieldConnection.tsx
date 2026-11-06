import { ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { HARBORSHIELD_CONNECTION } from '@/lib/harborshield-monitoring';
export function HarborShieldConnection() {
  return <section className="space-y-3 border-b border-border pb-5">
    <h2 className="flex items-center gap-2 text-xl font-bold"><ShieldCheck />HarborShield ThreeSixty</h2>
    <Badge variant="secondary">{HARBORSHIELD_CONNECTION.status}</Badge>
    <p className="text-sm text-muted-foreground">Curtis confirmed the HarborShield ThreeSixty portal project. Its separate connection awaits deployed address, signing credentials and matching permissions. The existing CRM homeowner portal remains available at /home. Nothing has been sent to another app.</p>
    <dl className="grid gap-2 text-sm sm:grid-cols-2"><div><dt className="font-semibold">Production portal URL</dt><dd>Not verified</dd></div><div><dt className="font-semibold">First on the Door</dt><dd>Optional subscription · no calls, texts or emails enabled</dd></div></dl>
    <details><summary className="cursor-pointer text-sm font-semibold">Connection requirements</summary><ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-muted-foreground"><li>Owner-confirmed production URL and app identity, plus provider-controlled verification.</li><li>Documented tenant/property mapping, verified acceptance, scoped sharing and revocation.</li><li>Partner activation and server-only signing credentials; add secrets in Project Settings → Secrets only after identity verification.</li><li>Storm-alert and property endpoints, delivery receipts and replay-safe event contract.</li><li>Verified subscription events and per-channel contact/consent verification before any Jackie outreach.</li></ul></details>
  </section>;
}