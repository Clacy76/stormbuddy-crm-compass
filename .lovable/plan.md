# Personal Gmail / Outlook email for salespeople and owners — audit and plan

## What exists today (checked in code and settings)
- **Email page** (`src/routes/_authenticated/dashboard.email.tsx`, 32 lines): a "Company mailbox not connected" notice for real companies and an illustrative demo for sandboxes. It does not connect, send, receive or sync anything.
- **System email sending** (`src/lib/email-templates/send-email.ts` and `src/routes/lovable/email/`): built-in app email, sent from `notify.stormbuddy.co` for team invites, crew invites and signing invites only. It cannot send as a salesperson's own address and cannot receive replies. The sender domain was already failing its DNS check, so even these emails may not arrive.
- **Lead page** (`dashboard.leads_.$leadId.tsx`): has only `mailto:` links, which open the person's own mail program. Nothing is logged in the CRM.
- **Messages records**: CRM "messages" rows exist (per-company, with owner and assignee access rules), but nothing connects them to a mailbox.
- **Gmail / Outlook connection setup**: **no Gmail or Outlook sign-in app is registered** for this workspace (checked both). There are no matching secrets, sign-in return addresses or mailbox tables. The only Google keys in the project are for Maps.
- **Access and tenant isolation**: company membership and per-record access rules are solid and can be reused. No mailbox data exists yet to protect.

Summary: personal Gmail/Outlook email is **entirely missing**. Only system notifications are real.

## Recommended user experience
- **Settings → My email**: a **Connect Gmail** button and a **Connect Outlook** button. Each shows its status: Connected (with address), Needs reconnect, or Not connected. Also a Disconnect option.
- **Private by default**: only the person who connected the mailbox sees it. Synced mail stays private until the user clicks **Share to CRM** on a conversation, which links that thread to a lead or customer. Teammates with access to that lead can then see the thread. A user can unshare it later.
- **Compose and reply on the lead page**: a From picker listing the user's connected addresses, a per-user signature for each address, attachments (from the computer or from the lead's documents), and a reply button inside the thread.
- **Replies**: replies in a shared thread attach to the lead automatically. New mail from a known customer address is suggested for linking, never linked automatically.
- **Provider honesty**: "Connect Outlook" works only for Microsoft-hosted mailboxes (Microsoft 365 or Outlook.com). An address hosted somewhere else (GoDaddy, one.com, cPanel, etc.), even if read in the Outlook program, cannot connect this way. The app will say so. "Connect Gmail" covers Gmail and Google Workspace. Support for other mail hosts would be a separate, later phase.

## Shortest path to a working version
1. **External setup by Curtis (blocker)**:
   - Google Cloud: create a web sign-in app. Enable the Gmail API with these permissions: read, send, modify, plus email/profile. Add the return address `https://connector-gateway.lovable.dev/api/v1/app-users/oauth2/callback` and publish the app. While Google's app review is in "Testing", users must reconnect every 7 days. Reading Gmail is a restricted permission, so a public release needs Google's verification and a yearly security review. Choosing "Internal" avoids this only for users in your own Google Workspace.
   - Microsoft Entra: register an app that allows both work and personal accounts. Grant these permissions: Mail.ReadWrite, Mail.Send, offline_access, openid/profile/email. Use the same return address. Some company tenants require their IT admin to approve it.
   - Enable offline access on both clients in workspace App User Connectors settings, then link them to this project. That provides the secret keys automatically; no keys go in chat.
2. **Database**: add encrypted per-user connection storage (`app_user_connections`), plus mailbox accounts, threads, messages and attachments. All of these are tied to company and user. Mail is visible only to its owner until shared. Sharing adds a link row checked against the lead's existing access rules.
3. **Server**: server actions to connect, finish connecting, disconnect and show status. Send/reply with attachments (Gmail uses the encoded raw-message format; Outlook uses sendMail/reply). Sync recent mail on open and on a scheduled refresh (Gmail change history, Outlook delta). Attachments are stored in a private bucket.
4. **Screens**: My email settings, the lead-page email panel, and the Email page becomes a real personal inbox. The sandbox demo stays labeled.
5. **Tests**: see below.

## Tests needed before calling it ready
- Unit tests: building messages (non-ASCII subjects, attachments, reply headers), linking rules, privacy rules (owner-only until shared; a shared thread is visible only to users with access to that lead; no cross-company access).
- Database checks: another user, another company and a signed-out visitor all get nothing.
- Real end-to-end check with Curtis's approval: connect a test Gmail and a test Outlook account, send one email to an address he owns, reply from outside, confirm the reply syncs and links, then test reconnect and disconnect. **No email is sent until he approves that test.**

## Blockers to call out
- No Google or Microsoft sign-in apps registered yet.
- Google verification of restricted permissions for users outside your own Workspace.
- Possible Microsoft tenant admin approval.
- The notify.stormbuddy.co DNS problem affects only system email, not this feature.

## Technical details
Uses Lovable App User Connectors (`google_mail`, `microsoft_outlook`) following the stored-key redirect flow. Keys are AES-GCM encrypted with the provided `APP_USER_CONNECTION_KEY_SECRET` and keyed by the user's auth ID. All provider calls run in authenticated server actions only. Shared mail is recorded in an `email_thread_links` row using `can_record` on the lead. This workspace rule will be recorded in AGENTS.md.
