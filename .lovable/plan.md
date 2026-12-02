# Customer chat audit: Storm Buddy CRM to HarborShield 360 (Dec 2, 2026)

Read-only audit. Nothing was changed, sent or published. No customer names, messages or secret values were read out.

## Short answer

The CRM lead's "Chat with customer" is not connected to the separate HarborShield 360 app. It is a chat that lives entirely inside the CRM. A homeowner can only reply by signing in to the CRM's own homeowner page (`/home`). No message has ever crossed between the two apps, and nothing is in place today that could carry one.

## What exists today

Three separate things are easily confused:

| Thing | Where it lives | Who sees it | Crosses to HarborShield 360? |
|---|---|---|---|
| Customer chat (lead page "Chat with customer & project rooms", and Conversations) | CRM only: `project_rooms` (kind direct) + `room_messages` | Company staff allowed on that lead, plus the invited homeowner on CRM `/home` | No |
| Staff-only: "Internal-only room" on a lead, and "Internal client note" in Conversations | CRM only | Company staff only; homeowners and guests are blocked by the database | No, and must never |
| HarborShield concierge | Separate HarborShield 360 app (`/concierge`), an AI assistant with its own private history per homeowner and property | That homeowner only | No; it is not a human chat and has no link to CRM leads |

HarborShield 360 also has its own human "contractor conversation" store (`conversations` / `messages`), which is the piece designed to receive CRM messages. It is separate from the concierge.

### Current path of a CRM message
1. Staff type in the lead's Customer chat. The message is saved straight into the CRM (`RoomChat.tsx` → `room_messages`).
2. The homeowner sees it only after accepting a CRM invitation (`/join/<token>`, bound to their exact email) and opening CRM `/home`.
3. A homeowner reply on `/home` is saved into the same room, so it appears on the same lead. This local loop works by design, but see "live records" below.

The on-screen text "They reply from HarborShield 360" refers to the CRM's own `/home` page, which carries HarborShield branding. It does not mean the separate app.

### Cross-app pieces that are built but switched off
- CRM: tenant/property/homeowner identifiers (`crm:<company>:h:<link>` etc.), `harborshield_bindings`, a held outbox, a signed callback receiver (`/api/public/harborshield/events` and `/response`), and a signed sender (`harborshield-adapter.server.ts`).
- The sender handles only "invite" and "project". It has no message operation, and nothing calls it: no button, no schedule.
- "Prepare portal sharing" only stores held records. For chat it stores room IDs with the note "no message bodies; canonical conversation contract pending".
- The callback receiver accepts only enrolment and consent events, not chat messages.

## Live state (observed, counts only)

| Check | Result |
|---|---|
| CRM secrets for HarborShield (`HARBORSHIELD_WEBHOOK_SECRET`, `HARBORSHIELD_CALLBACKS_VERIFIED`, any portal address or signing secret) | None exist |
| Live CRM callback endpoints, empty unsigned request | Both answer 503 "not enabled" |
| HarborShield tenant/property bindings | 0 |
| Held outbox events / received callbacks | 0 / 0 |
| CRM homeowner invitations (`homeowner_links`) | 0 in total |
| Customer chat rooms | 49 across 11 companies |
| Messages | 2, both from staff, in one non-demo company; 0 homeowner replies |
| Internal and group rooms | 0 |
| Live HarborShield app (`newlook.harborshield360.com`) partner message and invite endpoints, empty unsigned request | Deployed; both answer 401 "missing signature headers" |

So there is no active tenant, property, customer or lead binding of any kind, and the two staff messages on record could not have reached a homeowner.

One oddity to look at during repair: one homeowner room-membership row exists although there are zero homeowner invitations. I did not open it.

## Why it cannot work as-is (found by comparing both apps' current code)

1. No signing secret or portal address on the CRM side, and the sender is never invoked.
2. HarborShield now requires an `x-renquest-tenant` header carrying the company ID, and a secret bound to that company. The CRM sender does not send that header, so every call would be refused.
3. The CRM sender has no "post message" or "read messages" operation.
4. HarborShield does not push homeowner replies anywhere. Its code contains no sender to the CRM. Replies must be fetched by the CRM through the signed read endpoint, and the CRM has no code that does this.
5. HarborShield has no sender for the enrolment/consent callbacks the CRM receiver expects, so a binding could never reach "accepted".
6. The homeowner must first claim an invitation inside HarborShield 360; HarborShield answers "unknown customer; invite first" until then.

## Credentials and settings needed, and who controls them

| Item | Where | Controlled by | Status |
|---|---|---|---|
| Confirmed portal address (appears to be `https://newlook.harborshield360.com`) | CRM project secret | Curtis | Not set; address seen in HarborShield docs only, not owner-confirmed here |
| Signing secret for Storm Buddy, bound to one company ID | Same value in both projects' secrets (HarborShield: `RENQUEST_SECRET_STORMBUDDY_<company>` or `RENQUEST_TENANT_STORMBUDDY` + `RENQUEST_SECRET_STORMBUDDY`) | Curtis, entered in Project Settings → Secrets in each project, never in chat | CRM: missing. HarborShield: cannot be seen from here |
| "stormbuddy" partner marked active | HarborShield database | Curtis / HarborShield project | Seeded in code; live value not verified |
| Which CRM company goes first | Decision | Curtis | Open |
| Homeowner enrolment and consent | HarborShield 360 account | The homeowner | None exist |

## Checks available without touching real customers

- Already run: unsigned probes above; 2 unit tests proving the CRM sender holds without verified setup and never retries an ambiguous result; signature and timestamp tests.
- Available but not run now (it creates and deletes fictional accounts, so it is not read-only): `scripts/harborshield-test.ts`, which exercises the local CRM invite → `/home` → chat loop and cross-company blocking.
- Not possible yet: any signed round trip, because no shared secret exists.

## Not verified

- Whether HarborShield's live project has the Storm Buddy secret, tenant setting and active partner row.
- Whether live HarborShield matches the code snapshot I read (commit `4d242d28`).
- Local `/home` reply loop in the live app today (last tested in earlier work; zero live homeowner links now).
- Any end-to-end cross-app delivery, reply, revocation or duplicate handling.

## Smallest repair (needs your approval; reuses what is already built)

Keeps HarborShield's existing signed partner endpoints and the CRM's existing bindings, outbox and room chat. No new chat system, no shared database, no shared logins.

1. Setup, by Curtis: pick the first company; add the portal address and one company-bound signing secret to both projects' secrets. I then run a harmless signed read for a made-up customer ID and expect a clean "not found", proving identity and tenant binding before anything real moves.
2. CRM sender: add the company header, plus "post message" and "read messages". Every call stays blocked unless the secret, address and an explicit on-switch for that company are all present.
3. Enrolment: staff press the existing invite; the CRM registers the homeowner with HarborShield and shows HarborShield's own invite link. The binding becomes active only when HarborShield reports the homeowner enrolled. First step of the build is confirming which existing HarborShield response reports that; if none does, a small enrolment notice must be added in the HarborShield project (separate approval there).
4. Delivery: when staff send in a lead's Customer chat and that lead has an active binding, the same message is posted to HarborShield using the CRM message's own ID as the duplicate-proof key. The CRM copy stays the staff's record. Internal rooms, internal notes, group rooms and attachments are never sent.
5. Replies: while the lead chat or Conversations is open, the CRM fetches new homeowner messages for that binding with HarborShield's cursor and saves each once into that lead's Customer chat, marked as coming from HarborShield 360. A background fetch can follow later once the open-screen path is proven.
6. Revocation: removing homeowner access in the CRM, or HarborShield answering "revoked/unknown", stops both directions at once. History already saved stays readable to staff; nothing is deleted.
7. Proof before real use: one fictional company and fictional homeowner in both apps: send, reply, resend the same message (no duplicate), revoke (blocked), second company (cannot read). Clean up afterwards. Preview only; no publish and no real customer message without your say-so.

### Technical details
- Files: `src/lib/harborshield-adapter.server.ts`, `harborshield-contract.ts`, `harborshield-sync.functions.ts`, `RoomChat.tsx` (send hook for direct rooms only), `HarborSyncPanel.tsx` (status).
- One migration: `room_messages` gains origin + external message ID with a unique index (dedupe); `harborshield_bindings` gains a message cursor; a service-only function inserts a fetched reply only when the binding is accepted, the link is unrevoked and company/lead match.
- External IDs stay `crm:<company>:h:<link>`; HarborShield additionally prefixes the tenant, so one company can never address another's customer.
- Tests added beside `harborshield-contract.test.ts`: held without setup, tenant header present, same ID on resend, reply saved once, revoked binding refuses both directions, internal rooms never sent.

## Optional ideas
- Background reply fetch on a schedule.
- Photo/PDF attachments across apps (needs a separate file-sharing agreement on the HarborShield side).
- Correct the "They reply from HarborShield 360" wording until the connection is live.
