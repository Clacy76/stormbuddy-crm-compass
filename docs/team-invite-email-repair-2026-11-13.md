# Team invitation email repair — November 13, 2026

## A. Changes
- Traced Arturo's latest NBR team invitation, created at 17:10 UTC: the invitation persisted as pending with the selected sales role, but sender acceptance failed and no email was accepted for delivery.
- Added safe, specific Team & Seats failure explanations for an unverified sender domain, disabled app email, and sending-rate limits. The saved single-use invitation link remains available as a manual fallback.
- Did not change invitation authorization, roles, acceptance, workspace isolation, recipient addresses, or existing invitations.

## B. Reused components
- Reused the existing `TeamInvites` interface, authenticated invitation server functions, email template, saved delivery status, and Copy invitation link fallback.
- No replacement email provider, new sending path, or bypass of recipient suppression was introduced.

## C. Database changes
- None. No migration, role change, customer edit, invitation resend, or fixture was created.

## D. Integrations
- The configured sender is `notify.stormbuddy.co`.
- Managed email health reports **Needs attention** with `email_sender:provider`; project email setup is not finished because the sender is not ready.
- Public Google DNS returned NXDOMAIN for the sender subdomain's NS lookup, while `stormbuddy.co` resolves to one.com nameservers.
- Required delegation values reported by the email setup are `ns3.lovable.cloud` and `ns4.lovable.cloud` for `notify.stormbuddy.co`. The exact expected records and Check again control are in More → Emails.
- No delivery events were visible for the current retention window, consistent with sends rejected before acceptance. No email was sent during this repair.

## E. Tests actually run
- `bunx vitest run src/lib/team-invites.test.ts`: **10/10 passed**, including unverified-domain, disabled-email, rate-limit, generic-error redaction, external-domain, token, status, and sandbox-seat rules.
- `oj typecheck -b --noEmit`: **passed**.
- Read-only database inspection confirmed the failed saved invitation and its pending status.
- Real sending/inbox delivery was intentionally not attempted while the sender domain is failing and without a separately authorized real-recipient test.

## F. QC
- Invitation persistence and failure reporting: **PASS**.
- Actual email delivery: **NOT VERIFIED / BLOCKED** by sender DNS delegation.
- Build status is recorded separately from the latest preview build log; build success is not release approval.

## G. Known issues / blockers
- The owner must correct the two sender NS delegation records at one.com using the exact values shown in More → Emails, then use Check again. DNS propagation can take up to 72 hours.
- After verification, Arturo can resend the saved invitation; a controlled real-recipient inbox and acceptance check remains necessary.
- Clearer failure messages are preview code until an owner-authorized publication.

## H. Breaking risks
- Low: only error-note selection changed. Invitation creation, token security, email binding, authorization, acceptance, and suppression behavior are unchanged.
- The generic provider response is not exposed to users; server diagnostics remain server-side.

## I. Release readiness
- The code correction is ready for preview review, not published.
- Production email restoration requires the external DNS correction regardless of publication. No publish or outbound invitation was performed.

## J. Next action
- Curtis: in one.com DNS for `stormbuddy.co`, restore the two `notify.stormbuddy.co` NS records shown in More → Emails (`ns3.lovable.cloud` and `ns4.lovable.cloud`), then More → Emails → Domain settings → Check again.
- Once verified, authorize one real-recipient resend/inbox/acceptance check. Until then, use Copy invitation link rather than recreating the teammate invitation.

## Files changed
- `src/lib/team-invites.ts`
- `src/lib/team-invites.test.ts`
- `src/lib/team.functions.ts`
- `roadmap.md`
- `docs/team-invite-email-repair-2026-11-13.md`
