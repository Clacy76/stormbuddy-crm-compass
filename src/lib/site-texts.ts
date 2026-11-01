// Editable site wording. Each entry is a slot the super admin can change; the default is what the site shows until saved.
export type SiteTextDef = { key: string; page: string; label: string; default: string; long?: boolean };

export const siteTextDefs = [
  { key: "home.badge", page: "Home page", label: "Top badge", default: "The world's first Construction Intelligence Platform" },
  { key: "home.line1", page: "Home page", label: "Headline line 1", default: "Run the job." },
  { key: "home.line2", page: "Home page", label: "Headline line 2", default: "Beat the storm." },
  { key: "home.line3", page: "Home page", label: "Headline line 3 (highlighted)", default: "Grow the business." },
  { key: "home.intro", page: "Home page", label: "Intro paragraph", long: true, default: "Storm intelligence, jobs, measurements, supplements and material ordering — connected in one Construction Intelligence Platform. From the first opportunity to the next client conversation." },
  { key: "home.pillarsTitle", page: "Home page", label: "Platform section headline", default: "Everything between the storm and the final invoice." },
  { key: "home.ctaTitle", page: "Home page", label: "Bottom banner headline", default: "See StormBuddy on your next storm." },
  { key: "home.ctaText", page: "Home page", label: "Bottom banner text", default: "Take the interactive demo or book a walkthrough with the team." },
  { key: "bucket.title", page: "One bucket section", label: "Headline", default: "One bucket. Not six disconnected tools." },
  { key: "bucket.text", page: "One bucket section", label: "Text", long: true, default: "Leads in a spreadsheet, storms from a weather app, orders phoned to the yard, crews on a whiteboard. Pull every one of them into StormBuddy and watch the tabs disappear." },
  { key: "packages.title", page: "Packages & perks", label: "First on the Door headline", default: "First on the Door" },
  { key: "packages.text", page: "Packages & perks", label: "First on the Door text", long: true, default: "Know when a storm hits your clients. Put your roofing company first in the conversation." },
  { key: "harbor.title", page: "Packages & perks", label: "HarborShield 360 headline", default: "HarborShield 360 — your clients' dashboard for life" },
  { key: "harbor.text", page: "Packages & perks", label: "HarborShield 360 text", long: true, default: "A digital archive for your clients' home and family — photos, records, vendors, insurance, even buying a car. Included with the First on the Door package: give it to every client, monitor their roof, and be first on the door after every storm." },
  { key: "perks.title", page: "Packages & perks", label: "Perks headline", default: "Measure the roof. Finance the job. Find your next client." },
  { key: "sectors.title", page: "Residential & commercial", label: "Headline", default: "Residential and commercial. One platform." },
  { key: "sectors.text", page: "Residential & commercial", label: "Intro", long: true, default: "StormBuddy runs both sides of the business — storm-driven home repairs and commercial roof projects — in the same CRM, on the same map, with the same crews, orders and reports." },
  { key: "sectors.residential.text", page: "Residential & commercial", label: "Residential text", long: true, default: "Work storm territory door to door, measure with BuddyScope, send a branded proposal and follow the job through to invoice." },
  { key: "sectors.commercial.text", page: "Residential & commercial", label: "Commercial text", long: true, default: "Quote and track TPO, flat and low-slope work, order larger material loads, and keep subs and crews on the same job record." },
  { key: "adjusters.title", page: "Adjusters & veterans", label: "Adjusters headline", default: "For licensed adjusters" },
  { key: "adjusters.text", page: "Adjusters & veterans", label: "Adjusters text", long: true, default: "Work the same storm data roofers use. Track assignments, share loss documentation and keep every file in one place — with a special discount for adjusters who join StormBuddy." },
  { key: "veterans.title", page: "Adjusters & veterans", label: "Veterans headline", default: "We serve veterans" },
  { key: "veterans.text", page: "Adjusters & veterans", label: "Veterans text", long: true, default: "StormBuddy was built by people who served, and we help veterans start and scale roofing businesses — from the first door knock to the final invoice." },
  { key: "veterans.note", page: "Adjusters & veterans", label: "Veterans thank-you line", default: "Thank you for serving." },



  { key: "academy.title", page: "University page", label: "Headline", default: "Storm Buddy University — SBU" },
  { key: "academy.intro", page: "University page", label: "Intro paragraph", long: true, default: "Helping your team scale. Helping your team grow. Storm Buddy University is the training curriculum built right into the StormBuddy platform — so your salespeople, office staff and crews learn the same proven system you run your business on." },
  { key: "buddyscope.title", page: "BuddyScope page", label: "Headline", default: "BuddyScope" },
] as const satisfies readonly SiteTextDef[];

export type SiteTextKey = (typeof siteTextDefs)[number]["key"];

export const defaultTexts = Object.fromEntries(siteTextDefs.map((d) => [d.key, d.default])) as Record<SiteTextKey, string>;
