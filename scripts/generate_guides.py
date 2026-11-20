#!/usr/bin/env python3
"""Rebuild StormBuddy's seven downloadable PDF guides from reviewed content and fresh screenshots.

Usage: python3 scripts/generate_guides.py /tmp/manual-dist
Screenshots default to /tmp/browser/manual-refresh/screenshots; override with GUIDE_SCREENSHOTS.
The feature catalog is imported from src/lib/feature-catalog.ts through Bun so the app and PDFs agree.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
from io import BytesIO
from pathlib import Path
from xml.sax.saxutils import escape

from PIL import Image as PILImage
from pypdf import PdfReader
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    Image,
    KeepTogether,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

ROOT = Path(__file__).resolve().parents[1]
OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/manual-dist")
SHOTS = Path(os.environ.get("GUIDE_SCREENSHOTS", "/tmp/browser/manual-refresh/screenshots"))
OUT.mkdir(parents=True, exist_ok=True)
UPDATED = "November 20, 2026"
NAVY = colors.HexColor("#172C47")
ORANGE = colors.HexColor("#FF783D")
CANVAS = colors.HexColor("#F0F4F9")
INK = colors.HexColor("#243447")
MUTED = colors.HexColor("#526479")
PALE = colors.HexColor("#E7EDF4")
GREEN = colors.HexColor("#237A57")
AMBER = colors.HexColor("#9A5B00")

pdfmetrics.registerFont(TTFont("GuideSans", "/usr/share/fonts/truetype/DejaVuSans.ttf"))
pdfmetrics.registerFont(TTFont("GuideSans-Bold", "/usr/share/fonts/truetype/DejaVuSans-Bold.ttf"))

styles = getSampleStyleSheet()
styles.add(ParagraphStyle(name="GuideTitle", fontName="GuideSans-Bold", fontSize=26, leading=32, textColor=NAVY, spaceAfter=12))
styles.add(ParagraphStyle(name="GuideSubtitle", fontName="GuideSans", fontSize=12, leading=18, textColor=MUTED, spaceAfter=12))
styles.add(ParagraphStyle(name="GuideH1", fontName="GuideSans-Bold", fontSize=18, leading=23, textColor=NAVY, spaceAfter=8))
styles.add(ParagraphStyle(name="GuideH2", fontName="GuideSans-Bold", fontSize=12, leading=16, textColor=NAVY, spaceBefore=8, spaceAfter=4))
styles.add(ParagraphStyle(name="GuideBody", fontName="GuideSans", fontSize=9.4, leading=13.8, textColor=INK, spaceAfter=7))
styles.add(ParagraphStyle(name="GuideSmall", fontName="GuideSans", fontSize=7.8, leading=11, textColor=MUTED, spaceAfter=4))
styles.add(ParagraphStyle(name="GuideBullet", fontName="GuideSans", fontSize=9.1, leading=13.2, leftIndent=15, firstLineIndent=-9, textColor=INK, spaceAfter=4))
styles.add(ParagraphStyle(name="GuideNote", fontName="GuideSans", fontSize=8.5, leading=12.5, textColor=AMBER, backColor=colors.HexColor("#FFF6E8"), borderPadding=8, spaceBefore=6, spaceAfter=8))
styles.add(ParagraphStyle(name="GuideCaption", fontName="GuideSans", fontSize=7.3, leading=10, alignment=TA_CENTER, textColor=MUTED, spaceBefore=3, spaceAfter=6))
styles.add(ParagraphStyle(name="GuideCoverMeta", fontName="GuideSans-Bold", fontSize=10, leading=15, textColor=ORANGE, alignment=TA_CENTER))
styles.add(ParagraphStyle(name="GuideTOC", fontName="GuideSans", fontSize=10, leading=16, textColor=INK, leftIndent=8))

catalog_json = subprocess.check_output(
    ["bun", "-e", 'import { FEATURE_CATALOG, KNOWN_LIMITS } from "./src/lib/feature-catalog.ts"; console.log(JSON.stringify({features:FEATURE_CATALOG,limits:KNOWN_LIMITS}))'],
    cwd=ROOT,
    text=True,
)
CATALOG = json.loads(catalog_json)
FEATURES = CATALOG["features"]
LIMITS = CATALOG["limits"]


def P(text: str, style: str = "GuideBody") -> Paragraph:
    return Paragraph(escape(text).replace("\n", "<br/>"), styles[style])


def rich(text: str, style: str = "GuideBody") -> Paragraph:
    """Small trusted subset for generator-authored bold labels."""
    return Paragraph(text, styles[style])


def bullets(items: list[str] | tuple[str, ...]) -> list[Paragraph]:
    return [P(f"• {item}", "GuideBullet") for item in items]


def note(text: str) -> Paragraph:
    return P(f"Important: {text}", "GuideNote")


def header_footer(canvas, doc, title: str) -> None:
    canvas.saveState()
    width, height = letter
    if doc.page > 1:
        canvas.setFillColor(NAVY)
        canvas.rect(0, height - 24, width, 24, stroke=0, fill=1)
        canvas.setFillColor(colors.white)
        canvas.setFont("GuideSans-Bold", 7.5)
        canvas.drawString(40, height - 16, "STORMBUDDY")
        canvas.setFont("GuideSans", 7.2)
        canvas.drawRightString(width - 40, height - 16, title)
    canvas.setStrokeColor(PALE)
    canvas.line(40, 29, width - 40, 29)
    canvas.setFillColor(MUTED)
    canvas.setFont("GuideSans", 7)
    canvas.drawString(40, 17, f"Current preview edition · {UPDATED} · Screens use fictional sandbox data")
    canvas.drawRightString(width - 40, 17, f"Page {doc.page}")
    canvas.restoreState()


def cover(title: str, subtitle: str, description: str) -> list:
    return [
        Spacer(1, 0.75 * inch),
        P("STORMBUDDY · OWNER & STAFF LIBRARY", "GuideCoverMeta"),
        Spacer(1, 0.3 * inch),
        P(title, "GuideTitle"),
        P(subtitle, "GuideSubtitle"),
        Table([[""]], colWidths=[1.1 * inch], rowHeights=[5], style=TableStyle([("BACKGROUND", (0, 0), (-1, -1), ORANGE)])),
        Spacer(1, 0.28 * inch),
        P(description, "GuideBody"),
        Spacer(1, 0.2 * inch),
        note("This edition documents the current preview. Entries marked Preview code are not yet on the live site. Outside accounts and providers still require their own setup and authorization."),
        Spacer(1, 1.1 * inch),
        P(f"Reviewed and screenshots refreshed {UPDATED}", "GuideCoverMeta"),
        P("Fictional company and customer examples · no live orders, charges, messages or provider consent were used", "GuideCaption"),
        PageBreak(),
    ]


def build_pdf(filename: str, title: str, story: list) -> dict:
    path = OUT / filename
    doc = SimpleDocTemplate(
        str(path), pagesize=letter, rightMargin=40, leftMargin=40, topMargin=42, bottomMargin=40,
        title=title, author="StormBuddy", subject=f"StormBuddy guide updated {UPDATED}",
    )
    doc.build(story, onFirstPage=lambda c, d: header_footer(c, d, title), onLaterPages=lambda c, d: header_footer(c, d, title))
    reader = PdfReader(str(path))
    return {"file": filename, "title": title, "pages": len(reader.pages), "bytes": path.stat().st_size}


def screenshot(slug: str, max_width: float = 7.1 * inch, max_height: float = 6.15 * inch) -> Image:
    path = SHOTS / f"{slug}.png"
    if not path.exists():
        raise FileNotFoundError(path)
    source = PILImage.open(path).convert("RGB")
    # The capture viewport is intentionally tall; trim only unused lower canvas for a readable PDF image.
    source = source.crop((0, 0, source.width, min(1120, source.height)))
    scale = min(max_width / source.width, max_height / source.height)
    buffer = BytesIO()
    source.save(buffer, format="JPEG", quality=85, optimize=True)
    buffer.seek(0)
    return Image(buffer, width=source.width * scale, height=source.height * scale)


def screen_page(slug: str, title: str, intro: str, points: list[str], caution: str | None = None) -> list:
    story = [P(title, "GuideH1"), P(intro), screenshot(slug), P(f"Current preview capture · {UPDATED} · fictional sandbox data", "GuideCaption")]
    story.extend(bullets(points))
    if caution:
        story.append(note(caution))
    story.append(PageBreak())
    return story


def text_page(title: str, intro: str, sections: list[tuple[str, list[str]]], caution: str | None = None) -> list:
    story = [P(title, "GuideH1"), P(intro)]
    for heading, items in sections:
        story.append(P(heading, "GuideH2"))
        story.extend(bullets(items))
    if caution:
        story.append(note(caution))
    story.append(PageBreak())
    return story


SCREEN_GUIDE = [
    ("command-center", "Command Center", "Your daily starting point for actions, pipeline, weather, appointments and tasks.", ["Use the quick actions to add a lead, create a job or estimate, open Plan Builder, measure a roof or prepare materials.", "Simple and Advanced change the panels shown; Rearrange changes your own layout only.", "Role preview changes the display only. It never grants permissions or changes another user's account."]),
    ("daily-plan", "Daily Team Plan and personal routes", "Plan territories and goals, publish assignments, then compare them with real activity.", ["Owners/admins manage company-wide plans; sales managers and PMs manage only their recorded teams.", "Reads and Got it acknowledgements are separate. Neither counts as completed work.", "Personal routes use reviewed, verified-address stops and in-app reminders."]),
    ("calendar", "Calendar", "Schedule and edit company appointments, inspections, deliveries and installs.", ["Open an event to edit its details.", "Conflict checks use overlapping date/time and duration; items without a time are not treated as timed conflicts.", "Stormy scheduling still requires the permitted tools and confirmation."]),
    ("leads", "Leads", "The company sales pipeline with linked-work indicators and record-level access.", ["Search, sort and filter before opening a lead.", "Use Add Lead for one record, Import CSV for CSV/Excel files, or the screenshot importer for a reviewed image.", "A salesperson's visible records depend on own/assigned/team/company scope."]),
    ("lead-import", "Bulk CSV and Excel import", "Choose or drag multiple files, inspect mapping and preview before anything is saved.", ["Accepts .csv, .xls and .xlsx, including Century 21 reports with metadata above the header.", "Buyer contact fields are used; agent contact fields are not copied onto the buyer.", "Results separate imported, mapped, duplicate, needs-review and error counts. Unresolved rows stay visible with reasons."], "Reuploads are checked by normalized buyer/address including unit and source-scoped external IDs where present. No pin is guessed for an unresolved address."),
    ("lead-detail", "Lead workspace", "A single customer/property workspace for the full sales and production history.", ["Use the tabs for overview, inspection, sales/contracts, production, financials and documents.", "Measurements, estimates, proposals, orders and job roadmap remain linked to the same lead.", "Collapsible measurement sections keep the page manageable; source and verification notes remain attached."]),
    ("storm", "Storm Intelligence & Canvassing Center", "Observed weather evidence, radar-based hail estimates, monitored homes and canvassing tools.", ["Open an alert to zoom to its actual report, cell/detection bounds or NWS polygon.", "Use hail/wind modes, address history and city/state/ZIP claim-window filters.", "Lead pins open the CRM record; the selected pin rises above neighboring pins."], "Radar estimates and weather reports are not on-site observations. Chaser embeds/GPS are not implied by official directory links."),
    ("measurements", "Measurements", "Select an authorized lead or address and open the built-in roof measurement workflow.", ["Saved reports distinguish base area, waste, total and rounded order squares.", "More measurements covers siding, walls, roof lines and solar planning inputs.", "Measurement access requires an active subscription or owner-internal grant plus permission."], "Provider coverage and imagery rights vary. Approximate guides are not measurements; verify dimensions and roof scope in the field."),
    ("health-reports", "Property Inspection", "Create customer-ready inspections linked to real leads and jobs.", ["Use Take Photo for the rear camera on supported devices, or Upload Photos for one or more files.", "Photos save the draft first, stay tied to the exact inspection, and can be previewed or removed.", "Open the inspection from the linked customer workflow; photos are included in the PDF."], "A report records observations and recommendations; it does not certify concealed conditions."),
    ("estimates", "Guided Estimates", "Save and resume exact draft steps, complete applicable checklist items and review totals.", ["Estimates stay separate from proposals and signed agreements.", "Drafts cannot become proposals until server-validated completion and explicit human review.", "Plan quantities arrive only in a separate draft and never overwrite an existing estimate automatically."]),
    ("plan-builder", "Plan Builder library", "Open saved concept plans or start a blank plan without choosing a customer first.", ["Each card shows revision, area and proposed wall totals.", "A standalone plan can be associated with an authorized lead later.", "Concept drawings support customer review and estimating; they are not construction documents."]),
    ("plan-saved", "Stormy drafting, views and trade coordination", "A saved fictional three-bedroom concept showing native geometry and synchronized coordination tools.", ["Draft with Stormy creates editable geometry from validated intent; conversational changes apply as one undoable edit.", "Front orientation drives styled windows, front elevation and conceptual 3D from the same openings.", "Plumbing/electrical/HVAC layers include symbols, anchored routes, waypoints, checks and dated per-trade review."], "Crossings without heights are review flags, not confirmed clashes. No sizing, circuit loads, structural penetrations or code approval are prescribed."),
    ("plan-editor", "Photo-to-concept and manual editor controls", "Manual drawing remains available alongside AI and photo-assisted concept workflows.", ["Upload/capture photos or copy authorized job photos; originals and concept images remain separate.", "Garage, room, pergola and shed geometry requires user-confirmed dimensions and placement.", "Private underlays, two-point scale calibration, openings, undo, immutable revisions and scaled PDF export remain available."], "AI images never establish verified dimensions or hidden attachments. Partner sandboxes block the external image-edit call."),
    ("proposals", "Proposals", "Create editable customer proposals from scratch or from a completed reviewed estimate.", ["Choose designs and edit scope, prices, tax and deposit before saving or printing.", "The email action opens a reviewed draft through the user's connected mailbox.", "Proposal acceptance is not the same as a signed agreement; use Documents & Contracts for signing."]),
    ("agreements", "Documents & Contracts", "Build from templates, send signing links and track document events.", ["Save a draft before sending.", "Customers sign through an unguessable expiring token without a CRM account.", "Track draft, sent/viewed, signed and expired states from the document list."], "Sending requires an explicit action and working email delivery. Do not treat a saved draft as sent or signed."),
    ("campaigns", "Storm Campaigns", "Organize storm-focused audiences and monitor campaign/follow-up value.", ["Use the campaign summary to compare audience and progress.", "Customer outreach remains subject to the actual communication channel and authorization.", "A campaign record is not proof that an email, text or call was delivered."]),
    ("first-on-door", "First on the Door", "Review storm-response alerts, consent blockers and held drafts.", ["Core roofer alerts and manual follow-up remain separate from premium monitoring.", "Resolve property/consent blockers before any outreach.", "Stormy can summarize the plan but does not send or purchase a tier."], "HarborShield enrollment is not outbound-call consent. Delivery remains off until its own verified configuration exists."),
    ("jobs", "Jobs", "Move sold work through production stages while retaining job value, schedule and assignment.", ["Open a job for details and linked operations.", "Material orders belong to a same-company job.", "Job permissions and record scope apply throughout the workflow."]),
    ("commercial", "Commercial Roofing", "Organize properties, buildings and roof sections for low-slope work.", ["Create the property first, then its buildings and sections.", "Takeoff assumptions and overrides persist on each section.", "Proposals trace quantities back to actual roof sections."], "Progress billing, retainage, RFIs, daily logs, punch lists and manufacturer warranty registration are not included."),
    ("production", "Production Schedule", "Coordinate job timing, assignments, inspections and production status.", ["Use job-linked scheduling rather than creating a duplicate project record.", "Crew assignment uses owner-approved vendors/crews.", "Changes remain subject to company permissions and record scope."]),
    ("materials", "Material Order", "Prepare job-linked supplier orders with account, branch, ship-to and catalog review.", ["QXO, ABC and SRS retain separate authentication and environment settings.", "Save a draft before any enabled explicit submission.", "Ship-to suggestions require delivery validation and use the shared address lookup."], "No order is sent automatically. Supplier credentials, provider acceptance and submission support vary; ambiguity is never retried blindly."),
    ("purchasing", "Purchasing", "Review purchasing records and open printable purchase-order documents.", ["Use the order lines to review job and supplier context.", "Printable POs remain internal documents until an enabled supplier submission occurs.", "Purchasing totals do not replace the accounting ledger."]),
    ("supplements", "Macy Supplements", "Prepare an evidence-based insurance supplement for human review.", ["Macy reads the carrier estimate and photos to draft line items.", "Track review and approval on the job's supplement record.", "Stormy can hand off details but does not approve, pay for or submit the supplement."], "AI and human-writer supplements have separate per-supplement prices and require owner approval before any charge."),
    ("crews", "Crew Portal & Dispatch", "Owners invite external crews to limited job packets without creating CRM accounts.", ["Invites are hashed, expiring, revocable and bound to the invited email.", "Crews see only assigned jobs and never material prices.", "Company owners alone manage crew/vendor creation, approval and payment details."]),
    ("vendors", "My Vendors", "The single company vendor directory with owner-controlled vetting and private details.", ["Approved means active plus owner-verified license/insurance.", "Non-owner staff see only approved same-company choices where their workflow allows.", "Private notes, payment details and vetting remain outside non-owner lookups."]),
    ("trade-connect", "Trade Connect", "Find fencing, gutter, HVAC and other trades for an owner-reviewed vendor handoff.", ["The origin is checked before a vendor import is accepted.", "Duplicate detection uses company, source and source ID.", "New imported vendors remain unapproved until owner vetting."]),
    ("team", "My Team", "Arrange company members into manager-led teams and review allowed activity.", ["Owners, sales managers and project managers use the team destination.", "Manager scope comes from recorded teams, not a browser-selected role.", "Company role and record permissions still apply to every job and lead."]),
    ("chat", "Company Chat", "Internal company conversations with saved message history.", ["Use company chat for staff coordination rather than customer homeowner rooms.", "Membership and tenant isolation apply to saved messages.", "No external text or email is implied by an internal chat message."]),
    ("email", "Email", "Connect the signed-in user's own Gmail or Microsoft 365/Outlook mailbox.", ["Each person connects separately; mailbox contents and tokens are not shared with the company.", "Private threads remain owner-private unless explicitly shared to a lead.", "Proposal and lead email actions open reviewed drafts before sending."], "A connector being configured is not proof that a particular account is connected or that a provider accepted a message."),
    ("customer-progress", "Customer Progress", "Share selected project milestones and documents with homeowners.", ["Choose the information exposed through the scoped homeowner link.", "Customer updates remain separate from internal staff chat.", "Homeowners do not receive company CRM access."]),
    ("homeowner", "Homeowner view", "A separate invited-homeowner destination for shared projects and room messages.", ["A homeowner with no valid project link sees an empty state, as shown here.", "Contractor invitations determine which projects appear.", "HarborShield monitoring and local homeowner links remain separate consent/data paths."]),
    ("analytics", "System Analytics", "Review company pipeline and operating KPIs from saved records.", ["Use analytics for trends, then open the underlying workflow for action.", "Sandbox figures are fictional; live-company figures come from saved company data.", "A dashboard aggregate does not replace financial review."]),
    ("accounting", "Accounting and My Pay", "Track invoices, payments, refunds, credits, expenses, payroll and commissions.", ["Collected, invoiced and outstanding totals use dated ledger entries.", "Reps see only their own pay; managers control adjustments.", "QuickBooks is a separate setup-dependent handoff, not a claim of completed two-way sync."]),
    ("job-profit", "Job Profitability", "Compare revenue and job costs with traceable profit totals.", ["Review materials, labor and other job costs together.", "Use the underlying job and ledger records for corrections.", "Historical earned commissions are not retroactively changed by a profit review."]),
    ("marketing", "Stormy Marketing Center", "Prepare brand, SEO and campaign content with revisions and approval-first exports.", ["Owner/office review protects publishing decisions.", "Separate entitlement and AI allowance rules apply.", "Manual export does not publish to a social network."], "Official social publishing requires configured provider clients and explicit approval; no posting is implied."),
    ("marketplace", "Marketplace", "A central directory for available product and partner scopes.", ["Open the relevant product to review its own access and connection rules.", "Vendor, trade, lead and measurement scopes remain distinct.", "A listing or external availability response is not an activated integration."]),
    ("stormy", "Stormy AI Assistant", "One permission-scoped assistant with an honest skill registry and confirmed writes.", ["Ask about leads, pipeline, storms, schedules, jobs, books, training and navigation.", "Drafts and handoffs are labeled differently from working tools.", "Voice uses the same permission-filtered tools; writes require confirmation."], "Stormy never sends, orders, spends or submits supplements by itself. Macy remains a separate supplement specialist."),
    ("lead-generation", "Lead Generation", "Compare providers, save choices and prepare company-private requests.", ["Review provider coverage, lead types and request details.", "Saved providers, quote requests and campaign status remain company-private.", "Delivery remains pending until real source receipts exist."]),
    ("academy", "Academy", "Open Storm Buddy University and role-oriented learning.", ["Choose courses by company role and workflow.", "Use the downloadable manuals for the current CRM screen reference.", "Academy account linkage and course progress are separate from CRM feature access."]),
    ("access", "System Status & Connections", "A read-only owner diagnostic for code, configuration, connections and provider evidence.", ["Company owners see only owned-company/team evidence; platform super-admins retain the global view.", "Checked timestamps, runtime, provider environment and exact next actions stay beside each path.", "Failed reads remain unknown rather than becoming a false green or disconnected state."], "Refreshing performs authorized reads only. It does not call a provider to manufacture a successful test."),
    ("integrations", "Integrations", "Open external-service setup paths and their current requirements.", ["Use the named destination for each supplier, measurement, weather or accounting path.", "Keep company credentials and OAuth states isolated.", "Use System Status to distinguish configured, connected and provider-tested evidence."]),
    ("admin", "Settings and appearance", "Manage company settings, permissions and personal presentation options.", ["Modern/Workbench, palette and light/dark choices are per user and device.", "Server/database permissions decide what a role can actually do.", "Owner-only controls cannot be widened by a display role preview."]),
    ("support", "Help Center", "Create support requests and review staff replies.", ["Real companies use saved support requests.", "Partner sandboxes use clearly labeled simulated tickets.", "Do not include passwords, tokens or private mailbox contents in a support request."]),
    ("wishbox", "WishBox", "Submit and follow feature ideas with optional screenshots.", ["Your own wishes and admin-published updates remain visible through the board.", "Only opted-in ideas expose admin-written public text.", "Platform staff review internal notes separately."]),
    ("mobile", "Mobile & Privacy", "Review mobile-device behavior and notification/privacy controls.", ["Native shells retain the hosted CRM's server authorization.", "Device notification registration can be revoked when switching company or signing out.", "Native purchases remain disabled in the hosted-shell model."]),
    ("inbound", "Inbound Receptionist", "Configure the tenant-named incoming-call receptionist and transfer behavior.", ["Phone numbers and agents are provisioned separately by authorized platform staff.", "Minute usage and inbound product identity remain separate from Jackie Outbound.", "Carrier setup and an authorized test call are required before claiming live reception."], "The setup screen does not place a call. Missing webhook or carrier configuration keeps live reception unavailable."),
    ("outbound", "Jackie Outbound", "Review consent-gated outbound storm-call campaigns and dry runs.", ["Jackie Outbound is a separate fixed-name product from the Inbound Receptionist.", "Written recipient consent, DNC/opt-out, hours, frequency and caller-ID checks apply.", "Legal review and platform enablement are required before live dialing."], "The campaign dialer is off. HarborShield enrollment is not outbound AI-call consent."),
    ("guides", "Guides & Downloads", "Download the current manuals and search the same 97-capability inventory used in the feature-list PDF.", ["Filter by area, availability or search text.", "Open a category to review access and limitation notes.", "Use the live System Status page for account-specific connection evidence."]),
]


def owner_manual() -> list:
    s = cover("StormBuddy Owner Manual", "How a roofing company owner sets up and runs the business", "A current, screen-by-screen owner guide covering daily work, sales, field operations, money, team governance, connections and the expanded Plan Builder.")
    s += screen_page("command-center", "1. Command Center and daily control", "Start with the next action, daily plan, company KPIs and weather, then open the underlying workflow.", ["Use Simple/Advanced and Rearrange for your own display; these do not alter company data.", "Preview as is display-only and owner-only; real authorization still comes from company membership and permissions.", "Daily Plan notifications are in-app. Plan acknowledgements are not work activity."])
    s += screen_page("daily-plan", "2. Daily plans, meetings and scorecards", "Assign the day or week, then compare targets with actual timestamped activity.", ["Owners/admins manage company-wide plans; sales managers and PMs manage only their recorded teams.", "Teams and Zoom require separate per-host connections; manual links remain available and labeled.", "Personal routes and scorecards reuse real CRM records and own-only activity logs."], "No daily-plan email is sent. A published plan creates in-app notifications only.")
    s += screen_page("stormy", "3. Stormy and safe automation", "Stormy is the single assistant for navigation, reads, drafts, confirmed writes and specialist handoffs.", ["Tool availability follows the user's actual role and record access.", "Lead updates, scheduling, measurements and finance/task writes use the existing real data path and confirmation.", "Voice uses the same permission model; retries do not repeat a write."], "Stormy never sends, orders, spends or submits supplements by itself. Macy remains separate.")
    s += screen_page("storm", "4. Storm intelligence and weather provenance", "Use NOAA evidence, radar-based hail estimates, monitored properties and official source links.", ["Review observation/source times before using weather in a customer conversation.", "Deep links focus the actual event geometry rather than a generic home location.", "Canvassing filters help prioritize areas; they do not prove damage or insurance coverage."], "Do not describe radar estimates as measured on-site hail. Chaser video/GPS embeds remain link-only until licensed.")
    s += screen_page("leads", "5. Leads and record-level access", "The lead list is the entry to the complete customer/property record.", ["Owners can review company scope; sales and other roles see only their permitted own/assigned/team records.", "Linked indicators show property inspections, estimates, proposals, measurements and signed documents.", "Use the lead workspace rather than creating a parallel customer or job record."])
    s += screen_page("lead-import", "6. Bulk customer and buyer imports", "Import Storm Buddy CSV exports or Century 21 binary/modern Excel workbooks with a mapped preview.", ["Drag one or more .csv, .xls or .xlsx files onto the import area, or click to choose them.", "Review buyer name, full address/unit, phone, email, property type, status/value, ZIP and close date where supported.", "Duplicates are skipped rather than overwritten; review counts and row reasons before finishing."], "Agent fields never become the buyer contact. Geocode only valid suggestions; unresolved leads remain available without invented pins.")
    s += screen_page("lead-detail", "7. The lead workspace", "Keep inspection, sales, production, financial and document work on the same authorized lead.", ["Use the next-action and job-roadmap panels to move work without duplicating records.", "Order materials only after a same-company job exists and a verified supplier path is ready.", "More measurements supports siding, walls, roof lines and solar estimates with Buddy Scope-compatible math."])
    s += screen_page("measurements", "8. Measurements and imagery rights", "Open saved reports or run the built-in measurement workflow for an authorized lead/address.", ["An active CRM subscription or owner-internal grant and the correct permission are required.", "Base, waste, total and order squares remain separate and reports retain provider provenance.", "Trace corrections group structures and preserve original scans; licensed ortho work stays provider-separated."], "Google satellite tracing fails closed where rights are unavailable. Approximate guides, bounding boxes and photo estimates are not verified field dimensions.")
    s += screen_page("estimates", "9. Guided estimates and proposal conversion", "Complete the contextual checklist and explicit human review before a proposal can be created.", ["Save and resume the exact draft step; required and N/A items remain visible.", "Server rules validate evidence and completion; assistant-driven paths cannot bypass review.", "Totals transfer without sending, signing, invoicing or charging."])
    s += screen_page("plan-saved", "10. Plan Builder: Stormy, views and coordination", "Create concept drawings with native editable geometry rather than an image-only result.", ["Draft a one-story concept, then use conversational changes, styled front windows and synchronized elevation/3D views.", "Photo-to-concept preserves originals and requires confirmed dimensions before native addition geometry is created.", "Plumbing/electrical/HVAC layers include symbols, routes, waypoints, review flags and dated checklists."], "Concept/coordination drawings are not engineering or code documents. Rectangular layouts, simplified roofs and plan-view-only crossing checks remain limitations.")
    s += screen_page("proposals", "11. Proposals and reviewed email", "Build, save, print and optionally email a proposal through the user's own mailbox.", ["Proposal designs and editable commercial terms remain under proposal permission.", "Review recipient and text before sending; provider acceptance is required for delivery.", "Use a completed reviewed estimate when transferring estimate totals."])
    s += screen_page("agreements", "12. Documents and customer signing", "Create documents from owner-managed templates and track the complete signing lifecycle.", ["Save a draft, review the signer and send an expiring single-use signing path explicitly.", "Customers sign without CRM accounts through the validated public token.", "Audit document events and do not treat sent/viewed as signed."])
    s += screen_page("jobs", "13. Jobs and production", "Jobs are the shared operational record for schedule, crew, purchasing and profitability.", ["Keep job status and assignment current for Command Center and production views.", "Use Production Schedule for timing and Crew Portal for limited external assignments.", "Only owner-approved same-company crews/vendors can be selected by non-owner workflows."])
    s += screen_page("commercial", "14. Commercial roofing", "Use Property → Buildings → Roof sections for multi-structure low-slope work.", ["Takeoff assumptions and overrides remain saved per section.", "Commercial proposals trace back to real sections and quantities.", "Use the separate Commercial Roofing Guide for the workflow and limitations."])
    s += screen_page("materials", "15. Supplier material ordering", "Prepare a job-linked order with supplier-specific account and environment isolation.", ["QXO uses its own PKCE path; ABC/SRS retain separate confidential authentication.", "Review account, branch, catalog, pricing and ship-to before any enabled submission.", "Purchasing retains the order record and printable PO."], "No automatic submission or blind retry. A saved draft is not a supplier order; setup differs by provider and environment.")
    s += screen_page("supplements", "16. Macy Supplements", "Use Macy for an itemized, evidence-based supplement draft and documented approval.", ["Carrier estimate and photos remain linked to the job's supplement.", "Locked pricing/order fields and approval notes are server-enforced.", "Owner approval is required before any supplement charge or submission."])
    s += screen_page("vendors", "17. Owner-only crew and vendor governance", "The owner is responsible for vetting, approval and payment/liability details.", ["Only the company owner creates, edits, deletes, approves or manages crew/vendor payment details.", "Other roles receive approved same-company read/select access only where their work requires it.", "Trade Connect imports remain unapproved until owner vetting; crews never receive dashboard accounts."])
    s += screen_page("email", "18. Email and customer communication", "Each user connects their own Gmail or Outlook account and controls reviewed sending.", ["Keep private mailboxes separate from company-shared lead threads.", "Customer Progress and homeowner room messages use scoped project links.", "Company Chat is internal and does not prove customer delivery."])
    s += screen_page("accounting", "19. Accounting, payroll and commissions", "Use the company ledger for invoices, dated payments, expenses, payroll and role-scoped pay.", ["Reps see only their own commissions; managers approve adjustments.", "Job Profitability uses the same job and cost records.", "QuickBooks connection state is visible, but durable invoice/payment write-back remains incomplete."])
    s += screen_page("marketing", "20. Marketing and Marketplace", "Prepare reviewed marketing content and open the implemented product/partner scopes.", ["Marketing revisions and owner/office review protect publishing.", "AI allowance is entitlement-controlled; exports do not publish automatically.", "Marketplace listings do not activate external applications or integrations."])
    s += screen_page("access", "21. System Status & Connections", "Use the owner diagnostic as the single operational inventory instead of scattered assumptions.", ["Company owners see only their companies and team connection evidence.", "Configuration, connected account, provider evidence and runtime code are separate states.", "Refresh is read-only and failed reads remain unknown."])
    s += text_page("22. Customer, homeowner and external crew access", "These audiences deliberately do not receive ordinary company CRM accounts.", [("Homeowners", ["Use Customer Progress/shared items and room messages through scoped homeowner links.", "A homeowner without a valid project link sees no projects.", "HarborShield bindings and outreach require their own consent/configuration."]), ("External crews", ["Use an expiring, revocable, email-bound crew token.", "Crews see only assigned job packets and never material prices.", "Owners manage invitations and assignments; no crew dashboard role is created."]), ("Customers signing documents", ["Use the validated expiring signing token.", "No CRM login is required for the customer signing page.", "A sent link is not evidence of a completed signature."])])
    s += text_page("23. Current boundaries and owner checklist", "The app distinguishes built-in CRM work from outside-provider readiness.", [("Connection-dependent", ["Review Teams, Zoom, Gmail, Outlook, QXO, ABC, SRS, QuickBooks, Twilio and Buddy Scope in System Status.", "A configured setting is not a connected account and a provider page loading is not workflow acceptance.", "Perform only separately authorized provider tests; no order, charge, email, call or publishing is implied by this manual."]), ("Not represented as complete", LIMITS), ("Documentation release", ["The seven updated PDFs and searchable inventory are preview-code changes until an authorized publish.", "Screenshots use the isolated Audit Test Roofing fictional partner sandbox, not real customer records.", "For current account-specific evidence, use System Status rather than relying on a static PDF timestamp."])])
    return s


def sales_manual() -> list:
    s = cover("StormBuddy Sales Rep Manual", "Your day in StormBuddy, screen by screen", "A practical owner's-version-for-sales guide: find storm homes, work the lead, inspect and measure, estimate and propose, follow up, and review only your own pay.")
    s += screen_page("command-center", "1. Start with your next action", "Your Command Center combines today's plan, permitted leads, appointments, weather and quick actions.", ["Open the next action instead of guessing which record needs attention.", "Use Add Lead, Create Estimate, Plan Builder or Measure a Roof as the job requires.", "Your display role and permissions determine what you can see; the owner's role preview does not grant extra access."])
    s += screen_page("daily-plan", "2. Your Daily Plan and route", "Review assigned territory, goals, instructions and personal route stops.", ["Opening a plan marks the current version read; Got it is a separate acknowledgement.", "Acknowledgement never counts as doors, leads or completed tasks.", "Use verified-address stops for routing and save in-app reminders for follow-up."])
    s += screen_page("storm", "3. Find where to knock", "Use observed storm reports, radar-based hail history and claim-window filters to prioritize an area.", ["Search city/state/ZIP and set distance and claim-window filters.", "Open a map alert to inspect its actual location and source time.", "Use weather evidence as a reason to inspect, not as a promise of damage or coverage."])
    s += screen_page("leads", "4. Work your permitted leads", "Search and open the lead without creating a duplicate customer record.", ["Your list may be limited to own or assigned records.", "Add one lead, import a reviewed file or use the screenshot importer.", "Keep status, value, notes and next steps current so the Command Center remains useful."])
    s += screen_page("lead-import", "5. Import a lead list", "Use the same reviewed importer for CSV and Century 21 Excel lists.", ["Drag files into the import area or click to choose them.", "Review mapped buyer details and exclude duplicates before saving.", "Needs-review rows remain visible; correct the address from the map/lead workflow when permitted."], "Do not import agent contact details as the buyer. Duplicate reuploads are skipped, not overwritten.")
    s += screen_page("lead-detail", "6. Inspect and document the property", "Use the lead workspace for property inspections, photos, notes, measurements and the job roadmap.", ["Complete the property inspection and record actual observations.", "Keep customer contact and property details together.", "Use Collapse/Expand on measurement sections to focus on the current task."])
    s += screen_page("measurements", "7. Measure and verify", "Open the built-in measurement report for a permitted lead or address.", ["Review base, waste, total and order squares separately.", "Use exterior sections for siding, walls, roof lines and solar planning inputs.", "Check provider provenance and verify roof scope and field dimensions before ordering or contracting."], "Not every address has provider roof data. Approximate guides and photo estimates are not verified dimensions.")
    s += screen_page("estimates", "8. Complete a guided estimate", "Save your place, finish every applicable step and perform the explicit review.", ["Draft estimates are not proposals or signed agreements.", "Plan Builder quantities can be reviewed into a separate draft with zero prices.", "Only a completed reviewed estimate can create a proposal while preserving totals."])
    s += screen_page("plan-saved", "9. Use Plan Builder for additions", "Create a customer-review concept with editable walls, openings, labels and optional trade coordination.", ["Draft with Stormy or draw manually; all AI changes remain reviewable and undoable.", "Use front elevation/3D to discuss the same openings and assumptions.", "Photo concepts stay separate from confirmed geometry; trade routes are conceptual only."])
    s += screen_page("proposals", "10. Propose and follow up", "Create the customer proposal, print it or prepare a reviewed email.", ["Review scope, pricing, tax and deposit before saving or sending.", "Use Stormy for a follow-up draft, then send through the actual permitted channel.", "Use Documents & Contracts when a signature is required."])
    s += screen_page("stormy", "11. Let Stormy help safely", "Ask Stormy to find leads, answer pipeline questions, summarize weather, prepare appointments or draft follow-up.", ["Example: “How many of my leads are in each stage?”", "Example: “Open the lead at 418 Cedar Ridge Drive.”", "Confirm any write and review every outbound draft."], "Stormy cannot buy leads, send messages, spend money or submit supplements for you.")
    s += screen_page("accounting", "12. My Pay and goals", "Review only your own commissions, payout status and goals.", ["Month goals are personal display targets unless management sets a formal plan.", "Scheduled payouts are not paid until an authorized person marks them paid.", "Ask the owner/office about adjustments; another rep's pay remains private."])
    s += screen_page("guides", "13. Keep learning", "Use Guides & Downloads for the full current feature inventory and role manuals.", ["Search the inventory by tool or workflow.", "Open Academy for courses and Help Center for support.", "Use WishBox for a feature request; do not include credentials or sensitive customer details."])
    return s


def manual_and_diagnostic() -> list:
    s = cover("StormBuddy Manual, Complete Feature List & Diagnostic", "The short how-to, 97 capabilities, and how to verify current status", "One canonical inventory shared with the searchable Guides & Downloads page. Every entry identifies its access, availability and live-versus-preview code state.")
    s += text_page("Part 1 — Getting started", "Sign in with an authorized existing account, then use the left navigation and top-bar search.", [("Access", ["Arbitrary signup does not grant CRM access; use an approved company invitation or verified onboarding.", "Company roles and record scope determine what each person can see and do.", "Customer, homeowner and external-crew token paths remain separate from staff CRM access."]), ("Daily workflow", ["Start at Command Center and the Daily Team Plan.", "Use Sales for leads/estimates/plans/proposals/documents; Field for storms and measurements; Operations for jobs and production.", "Use Business for accounting, analytics, marketing, Stormy and training; use Settings & Admin for connections and diagnostics."]), ("Status vocabulary", ["Built in: the CRM path is implemented. It does not assert outside-provider success.", "Review / handoff: a person must review, confirm, send, sign or finish the work.", "Connection required: an outside account, credential or provider setup is still needed.", "Simulation / limited: a demo or narrower implemented scope is explicitly labeled.", "Live code / Preview code: the application revision where the capability currently exists."])])
    s += text_page("Part 2 — Complete feature inventory", f"Reviewed {UPDATED}: {len(FEATURES)} implemented or visible capabilities. The same data drives the searchable app inventory.", [("How to use this list", ["Open the related screen from the app inventory.", "Read Access before sharing a workflow with another role.", "Read Limit / next step before treating a setup or draft as a completed external action."])])
    current = None
    for feature in FEATURES:
        if feature["category"] != current:
            current = feature["category"]
            s.append(P(current, "GuideH1"))
        availability = {"built": "Built in", "review": "Review / handoff", "setup": "Connection required", "limited": "Simulation / limited"}[feature["availability"]]
        release = "Live code" if feature["release"] == "live" else "Preview code"
        entry = [
            P(feature["name"], "GuideH2"),
            P(feature["description"], "GuideBody"),
            P(f"{availability} · {release} · Access: {feature['access']}", "GuideSmall"),
        ]
        if feature.get("note"):
            entry.append(P(f"Limit / next step: {feature['note']}", "GuideSmall"))
        s.append(KeepTogether(entry))
        s.append(Spacer(1, 4))
    s.append(PageBreak())
    s += text_page("Part 3 — Diagnostic and known boundaries", "Static documentation is a reviewed snapshot. Use System Status & Connections for current account-specific evidence.", [("Important boundaries", LIMITS), ("Documentation capture evidence", ["44 main CRM route/dialog captures passed content checks with zero console/page errors; the separate empty homeowner state was also captured.", "Populated fictional lead-detail and saved-plan captures passed with zero browser page errors.", "All 15 palettes, three dark-mode examples and Workbench were captured from the current preview.", "No real customer data was intentionally used in the new screenshots; the fictional Audit Test Roofing partner sandbox is identified on every capture."]), ("How to verify now", ["Open System Status & Connections as a company owner or verified platform super-admin.", "Compare code in runtime, configuration, connected record and provider evidence independently.", "Do not infer provider success from a page opening, a saved draft or a configured identifier."])])
    return s


def commercial_guide() -> list:
    s = cover("StormBuddy Commercial Roofing Guide", "Properties, buildings, roof sections, takeoff and proposals", "A focused owner/staff guide to the implemented low-slope commercial workflow and the boundaries that remain outside it.")
    s += screen_page("commercial", "1. Start with the property", "Commercial work is organized as Property → Buildings → Roof sections so every quantity has a physical parent.", ["Create the property with its real company address.", "Add each building beneath that property, then each distinct roof section beneath the building.", "Database parent checks reject cross-company relationships."])
    s += text_page("2. Build the roof-section takeoff", "Each section retains its system assumptions and editable overrides.", [("Section inputs", ["Record measured area and the low-slope system: TPO, EPDM, modified bitumen or coating as applicable.", "Review insulation, edge metal, fasteners and accessories.", "Keep separate sections where system, age, slope or scope differs."]), ("Auditable quantities", ["Takeoff math derives quantities from area and visible rules.", "Overrides save with the section so later reviewers can see what changed.", "Verify field dimensions, existing conditions and manufacturer requirements before ordering or contracting."])], "The takeoff is an estimating aid, not a manufacturer design, engineering review or warranty approval.")
    s += text_page("3. Create a proposal from real sections", "Commercial proposals use the property's actual roof sections rather than an unrelated blank scope.", [("Review before proposal", ["Confirm buildings, sections, quantities and overrides.", "Review scope and commercial terms with the customer.", "Keep proposal and later contract/signature steps distinct."]), ("Traceability", ["Scope, quantities and pricing trace back to measured sections.", "Company jobs permission and tenant RLS protect the property hierarchy.", "Changes require review; no hidden duplicate property or proposal record is needed."])])
    s += screen_page("materials", "4. Materials and purchasing", "Use job-linked material drafts and printable purchasing documents with explicit supplier paths.", ["A same-company job is required for Material Order.", "Supplier account, branch, environment and ship-to remain provider-specific.", "No live submission is implied by a takeoff, proposal, saved draft or printable PO."])
    s += text_page("5. What is not included", "Keep these items in your existing project-management process until a separate approved implementation exists.", [("Commercial boundaries", ["Change-order e-sign workflow is not documented as complete here.", "Progress billing and retainage are not built in.", "RFIs, daily logs and punch lists are not built in.", "Maintenance contracts and manufacturer warranty registration are not built in.", "Live supplier ordering depends on the individual provider connection and enabled submission support."]), ("Owner review", ["Use System Status for current supplier connection evidence.", "Do not infer QXO, ABC or SRS readiness from another provider's state.", "No external order, charge, email or webhook action was used to produce this guide."])])
    return s


def super_admin_manual() -> list:
    s = cover("StormBuddy Super Admin Manual", "Platform access, tenant boundaries and go-live governance", "For verified platform owners/super-admins. Company ownership and platform administration remain distinct authorities; neither is inferred from a display name or browser role picker.")
    s += text_page("1. Authority and identity", "Preserve Curtis Lacy's verified platform-owner access while protecting each tenant's independent company owner.", [("Platform versus tenant", ["Platform super-admin is separate from tenant/dealer/venue/company managers.", "A platform role alone does not create company ownership or unrestricted tenant impersonation.", "Company owners receive tenant-scoped diagnostics; the platform view retains global operational evidence."]), ("Administrator Access", ["List, grant/invite, change and revoke named administrators through verified identities.", "Use email-bound, expiring, single-use invitations with confirmation and audit history.", "Protect the owner/last super-admin from lockout and use secure recovery.", "Ordinary admins cannot promote themselves; no first-signup-wins or shared/hardcoded passwords."])])
    s += text_page("2. Access requests and company onboarding", "Signing in does not open the CRM by itself.", [("Company access", ["Companies are created only through approval, verified invitation, isolated sandbox or signed billing activation.", "Review company requests without treating them as platform-administrator approvals.", "Preserve legitimate existing grants and MFA; never merge identities from similar display names or email guesses."]), ("Invitations", ["Company invitations are email-bound, expiring and single-use.", "Supplier sandbox invitations remain separate from generic CRM invitations.", "Creating an invitation does not prove email delivery."])])
    s += screen_page("access", "3. System Status & Connections", "Use the global platform view for operational evidence and the company-owner view for scoped tenant self-diagnosis.", ["Separate runtime code, configured settings, connected records and provider evidence.", "Expose sanitized errors and timestamps only; never expose tokens, secrets or mailbox contents.", "Keep Renquest/platform-private inventories out of company-owner queries."], "Refreshing is read-only. A provider test, order, message, meeting, access grant or charge requires separate authorization.")
    s += text_page("4. Sandboxes, partner access and phone demos", "Partner demonstrations share the platform database only under explicit server-enforced isolation.", [("Sandbox rules", ["Each partner demo uses an isolated fictional company.", "Block charges, emails, texts, real phone calls, supplier orders and paid lookups on the server.", "Sandbox membership never disables or simulates a user's separate real-company actions.", "Resets are destructive to demo changes and require deliberate confirmation."]), ("Phone and supplier demos", ["AI Phone demo scenarios are simulated and write only allowed demo records.", "QXO, ABC and SRS authentication remains separate; never copy credentials or roles across projects.", "A sandbox entitlement does not activate live paid access."])])
    s += text_page("5. Phone, support and WishBox administration", "Use the dedicated platform queues rather than granting tenant authority.", [("Phone agents", ["Provision inbound and outbound products separately with company/number consistency checks.", "Require deliberate confirmation and limits for carrier number purchase/release.", "Keep inbound and outbound minutes, products and billing distinct.", "Package terms remain draft until separately wired and approved."]), ("Support and feature requests", ["Reply to real company support through the authorized staff queue.", "Keep internal WishBox review notes private; publish only opted-in admin-written updates.", "Never request or expose credentials in support or feature-request content."])])
    s += text_page("6. Release and governance checklist", "Build success is not release approval.", [("Before release", ["Review the actual production source revision and every intervening change category.", "Run focused authorization tests, the full regression suite, typecheck/build and signed-in browser checks for the central flow.", "Inspect database policies/grants and preserve owner/last-super-admin lockout protection.", "Confirm owner authorization for the exact release scope; do not silently bundle unrelated queued work."]), ("After release", ["Verify the actual production revision and the released central flow.", "Report implemented versus missing controls, owner ASSIGNED versus PENDING, actual tests and unresolved limitations.", "Do not claim external-provider acceptance without real evidence.", "No silent publishing, provider charges or destructive data changes."])])
    return s


def color_guide() -> list:
    s = cover("StormBuddy Customization & Color Themes", "Every palette, dark mode and Workbench shown on the current Command Center", "Fifteen palettes refreshed from the current preview, plus dark-mode and Workbench examples. Appearance choices are personal and do not change company data or permissions.")
    s += screen_page("admin", "How customization works", "Open Settings → Appearance or use the top-bar appearance control.", ["Modern is the default; Workbench is an optional presentation of the same workflows.", "Choose any of 15 palettes and light/dark mode. Choices are remembered per device.", "Use ES for the Spanish interface and Rearrange on supported dashboards for panel order.", "KPI meaning stays consistent: green for positive/money-in, yellow for attention and red for urgent action."])
    palette_names = [("storm", "Storm Navy", "Signature · deep navy with the signature orange."), ("forest", "Forest Green & Gold", "Team colours · deep green with a gold highlight."), ("action", "Navy & Action Green", "Team colours · classic navy with a bright green accent."), ("silver", "Navy & Silver", "Team colours · navy with a cool silver-blue highlight."), ("steel", "Black & Gold", "Team colours · near-black with a bold gold accent."), ("bengal", "Black & Orange", "Team colours · near-black with a vivid orange highlight."), ("raiders", "Black & Silver", "Team colours · near-black with a clean silver accent."), ("scarlet", "Scarlet & Gold", "Team colours · deep scarlet with a red-gold highlight."), ("cardinal", "Cardinal & Black", "Team colours · dark cardinal red throughout."), ("ember", "Burgundy & Gold", "Team colours · warm burgundy with a gold accent."), ("purple", "Purple & Gold", "Team colours · royal purple with a gold highlight."), ("royal", "Royal Blue & Yellow", "Team colours · bright royal blue with a yellow accent."), ("aqua", "Aqua & Navy", "Team colours · navy with a teal-aqua highlight."), ("midnight", "Midnight Green & Silver", "Team colours · deep green with a soft silver-teal accent."), ("slate", "Slate & Sky", "Team colours · dark slate with a sky-blue highlight.")]
    for slug, name, description in palette_names:
        s += screen_page(f"theme-{slug}", name, description, ["The same fictional Command Center is used so only the appearance changes.", "Navigation, buttons and highlights follow the palette; record values and permissions do not change.", "Use the appearance control to preview another palette at any time."])
    for slug, name in [("storm", "Storm Navy"), ("bengal", "Black & Orange"), ("purple", "Purple & Gold")]:
        s += screen_page(f"theme-{slug}-dark", f"{name} — dark mode", "The same palette with the current dark surface treatment.", ["Dark mode changes presentation only.", "Text, navigation and panel contrast remain part of the shared theme system.", "Set the mode independently on each device you use."])
    s += screen_page("workbench-command-center", "Workbench appearance", "The optional Workbench presentation on the same fictional Command Center.", ["Choose Modern or Workbench from Appearance settings.", "Both presentations use the same company records, routes and permissions.", "Palette and dark mode remain available in either style."])
    s += text_page("Good to know", "Appearance is personal and reversible.", [("Saved choices", ["Set the appearance on your phone and computer separately.", "Changing themes never touches company records, teammates' screens or role permissions.", "Screens shown here use the fictional partner sandbox so examples contain no real customer lists."]), ("Troubleshooting", ["If a choice does not survive a reload, check whether browser storage is available.", "Use Settings → Appearance when the compact top-bar menu is not convenient.", "System Status is for connections, not appearance; appearance requires no provider connection."])])
    return s


def screen_guide() -> list:
    s = cover("StormBuddy Complete Screen Guide & Glossary", "Current screens, feature boundaries and plain-language explanations", f"{len(SCREEN_GUIDE)} illustrated destinations/workflows plus the expanded Plan Builder, access rules and glossary. Every screenshot was refreshed from the current preview with fictional data.")
    s += text_page("How to use this guide", "Find the screen that matches your task, then read its access and limitation notes before acting.", [("Navigation", ["Command Center and Calendar sit at the top; Sales, Field, Operations, Communications, Business and Settings & Admin group the remaining screens.", "Permissions hide destinations that do not apply, but a hidden menu is not the authorization check itself.", "Use the searchable feature inventory on Guides & Downloads to find a capability by name."]), ("Screenshot key", ["Every new capture uses Audit Test Roofing — not a customer, an isolated fictional partner sandbox.", "The orange demo banner is intentional: nothing is charged, emailed, texted or ordered in that workspace.", "An empty screen can be the correct state for a new workflow; it is not filled with invented customer data to look complete."])])
    for slug, title, intro, points, *rest in SCREEN_GUIDE:
        if slug == "guides" and not (SHOTS / "guides.png").exists():
            continue
        s += screen_page(slug, title, intro, points, rest[0] if rest else None)
    s += text_page("Plain-language glossary", "Terms used across StormBuddy and these manuals.", [("Records and access", ["Company / tenant: one company's isolated workspace and records.", "Role: a database-backed company or platform authorization, not a visual selection.", "Record scope: whether a user can access own, assigned, team or company rows.", "Lead: a prospect/customer-property record that links sales and production work.", "Job: the sold-work record used for production, purchasing and profitability."]), ("Sales and plans", ["Estimate: an internal guided cost/scope draft; not a proposal or contract.", "Proposal: a customer-facing offer that can be saved, printed or emailed after review.", "Concept plan: an editable customer-review drawing, not a construction document.", "Revision: an immutable saved plan snapshot with geometry provenance.", "Coordination flag: a plan-view issue to review, not a confirmed 3D clash or code violation."]), ("Weather and measurements", ["Observed report: a source event with an actual observation time and location.", "Radar hail estimate: a calibrated radar-based estimate, not an on-site measurement.", "Base squares: roof area before waste; order squares: the rounded ordering quantity after the applicable waste calculation.", "Approximate guide: visual geometry excluded from measured totals until properly traced and reviewed."]), ("Connections", ["Configured: required settings exist; does not prove a connected account.", "Connected: a saved account/company connection exists; does not prove a recent provider call succeeded.", "Provider evidence: a dated provider or verified runtime result, kept separate from configuration.", "Draft: saved work that has not been sent, ordered, signed or submitted.", "Preview code: implemented in the current preview but not necessarily published to the live site."])])
    s += text_page("Important boundaries", "These limitations are part of the product description, not hidden fine print.", [("Current boundaries", LIMITS), ("When in doubt", ["Open System Status & Connections for the current runtime and account evidence.", "Do not treat screenshots, sample records, drafts, directory listings or a configured setting as proof of an external action.", "Use Help Center without including passwords, access tokens or sensitive mailbox/customer content."])])
    return s


manifest = [
    build_pdf("StormBuddy_Owner_Manual.pdf", "StormBuddy Owner Manual", owner_manual()),
    build_pdf("StormBuddy_Sales_Rep_Manual.pdf", "StormBuddy Sales Rep Manual", sales_manual()),
    build_pdf("StormBuddy_Manual_and_Diagnostic.pdf", "StormBuddy Manual, Feature List & Diagnostic", manual_and_diagnostic()),
    build_pdf("StormBuddy_Screen_Guide_and_Glossary.pdf", "StormBuddy Screen Guide & Glossary", screen_guide()),
    build_pdf("StormBuddy_Commercial_Roofing_Guide.pdf", "StormBuddy Commercial Roofing Guide", commercial_guide()),
    build_pdf("StormBuddy_Super_Admin_Manual.pdf", "StormBuddy Super Admin Manual", super_admin_manual()),
    build_pdf("StormBuddy_Color_Themes_Guide.pdf", "StormBuddy Customization & Color Themes", color_guide()),
]
(OUT / "manifest.json").write_text(json.dumps(manifest, indent=2))
print(json.dumps(manifest, indent=2))
