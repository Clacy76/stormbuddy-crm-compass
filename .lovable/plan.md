# Diagnosis: StormBuddy notification emails (read-only, Nov 16 2026 17:15 UTC)

## Finding
System notification email (team invites, signing invites) is blocked because the sender domain `notify.stormbuddy.co` does not exist in public DNS. This is still true today.

## Evidence
- Email setup status: `notify.stormbuddy.co` = **Needs attention**; setup unfinished; expected nameservers `ns3.lovable.cloud`, `ns4.lovable.cloud`.
- Public DNS (1.1.1.1 / 8.8.8.8): `notify.stormbuddy.co` returns **NXDOMAIN** with no NS, A, MX or TXT records.
- Parent `stormbuddy.co` is served by `ns01.one.com` / `ns02.one.com`. Asking one.com directly returns only the root SOA, so **one.com has no delegation for `notify`**.
- Delivery logs (14-day window since Nov 2): **zero events**. No sent, rejected or queued message was accepted.
- Latest invites (`company_invites`): Nov 15 failed ("sender domain needs repair"); Nov 13 x2 failed ("sender did not accept"); older Nov 1–4 never sent.

## Not related
The Gmail connection is separate: it sends from each person's own mailbox and does not use `notify.stormbuddy.co`. It does not fix system invitations, and this DNS issue does not affect it.

## Fix (one.com DNS for stormbuddy.co only)
Add two records. Do **not** change the root domain nameservers.

```text
Type  Host/Name  Value
NS    notify     ns3.lovable.cloud
NS    notify     ns4.lovable.cloud
```

Then: wait for DNS, open **More → Emails → Check again**, finish the email setup, and **Resend** the failed invitations (or keep using **Copy invite link**).

If one.com does not allow NS records on a subdomain, use another supported option: move DNS hosting to a provider that supports NS records, or transfer the domain to Lovable.

No code was changed and no emails were sent.
