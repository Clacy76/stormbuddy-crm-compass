# Meeting and email connection pathways audit — November 19, 2026

| Provider | Real path in CRM | Configured | Connected | Provider-tested | Blocker | Next action |
|---|---|---|---|---|---|---|
| Gmail | Email → Connect Gmail (per user) | Yes, Storm Buddy Google client 372332830839-… | Curtis only | Authorize page reached; Curtis completed | Google app audience (Testing) blocks accounts not listed | Owner adds the exact Google account as test user in project 372332830839, or publishes the app |
| Outlook | Email → Connect Outlook (per user) | Yes, auc_01m7rty4a2ezsv7tahchmfqc8a | Curtis only | Authorize page reached; Curtis completed | GoDaddy M365 tenants may need admin consent | Arturo uses Connect Outlook with arturo@tothshield.com |
| Microsoft Teams | Plan → Virtual sales meetings → Connect Teams (per host, per company); dashboard instant meeting | **No** Teams App User Connector client in workspace | No | Not possible | Missing Teams client; Outlook mail scopes do not grant OnlineMeetings | Owner registers Teams client (Entra app with OnlineMeetings.ReadWrite) in workspace App User Connectors and links it |
| Google Meet | Plan → Virtual sales meetings card (status only) | **No** Google Calendar client; no Meet create code | No | Not possible | Missing Calendar client and Meet hosting code | Owner registers Google Calendar client; then a Meet hosting build is required |
| Zoom | Manual link only | No connector exists in catalog | No | Not possible | No supported Zoom connector | Use labeled Manual link, or approve a custom Zoom app integration |

## Fixes (preview)
- Teams connect used the old named-window popup that could load inside the preview frame; now uses the shared frame-safe launcher.
- Teams OAuth failures now relay the short provider code and show admin-consent, single-tenant, callback, personal-account guidance (`meetingConnectError`, tested). Return page relays a bounded error code only.
- Added honest Google Meet status card and owner setup steps for Teams, Google Meet and Zoom with exact links. No fake connected state; create buttons stay disabled until a real host is connected.
- No meetings, events, emails, consent, grants or credentials touched. Training sandbox untouched.

## Checks
Focused tests 26/26; signed-in Plan page in Modern, Workbench and 390px mobile shows all cards, no overflow, no page errors.

## Release
Not published. The branch contains other unpublished work (Workbench artwork, SRS, Plan Builder, mail guidance etc.), and publishing deploys the whole branch, so a task-only release is not possible. Prerequisite: owner approves publishing the full current preview, or reviews those changes first.
