# Screenshot handoff for Stormbuddy 2.0 marketing site

## What exists today (verified)

- **Newest captures: Nov 6, 2026, 02:38–02:40 UTC**, signed-in desktop (1280 wide), 24 screens. They show the **Measure a Roof** button on the Command Center and **Live Storm Chasers** in the Storm Center.
- **They have no public web addresses.** Right now they exist only in two places:
  1. Inside the guide PDFs, which are public:
     - https://newlook.stormbuddy.co/docs/StormBuddy_Owner_Manual.pdf
     - https://newlook.stormbuddy.co/docs/StormBuddy_Sales_Rep_Manual.pdf
     - https://newlook.stormbuddy.co/docs/StormBuddy_Screen_Guide_and_Glossary.pdf
     - https://newlook.stormbuddy.co/docs/StormBuddy_Color_Themes_Guide.pdf (palette captures, 02:45–02:47 UTC)
     These URLs only work after the app is published. Images inside a PDF are compressed and can't be linked one by one.
  2. A temporary working folder that gets erased when the sandbox restarts.
- **Older set in Files:** "StormBuddy_CRM_Screenshots_2026-11-06" (48 PNGs, 01:31 UTC). This set is **out of date for the Storm Center**: it was captured before Live Storm Chasers was added. Don't use 38_storm.png.

## Live tracking: what works and what isn't connected (for marketing copy)

- **Working:** NOAA radar hail cells (last 24h, color-coded by size), radar playback for the last 50 minutes, the "Hail detected" glow on the Command Center, NWS weather.gov alerts, NOAA SPC storm reports with times, and state/hazard/hail filters.
- **Not connected (outside links only):** Severe Studios (shows "Connection pending provider access"), Spotter Network, Highways & Hailstones and WeatherTV. There's no live chaser video and no chaser GPS in the app.
- The Command Center shows "Interactive practice version with sample data." Marketing copy should keep that label or say the screen shows sample data.

## Plan (after approval)

1. Copy all 24 newest PNGs into a new Files folder, `StormBuddy_Marketing_Screenshots_2026-11-06_0238UTC/`, keeping their current names (01-command-center.png … 24-guides.png). Do this before the temporary folder is erased.
2. Add a `HANDOFF.md` to that folder with:
   - the file list and capture time for each screenshot
   - which older marketing image each one replaces (key ones: 01-command-center.png for the dashboard hero, 06-storm-center.png for storm tracking, 05-measurements.png, 02-stormy.png, 15-commercial.png)
   - the working vs. not-connected tracking notes above, plus a ready-to-paste prompt for the Stormbuddy 2.0 chat
3. Bundle the folder as a ZIP and add both to a Files collection, so the files can be attached in the Stormbuddy 2.0 project. They'll be uploaded there as that project's own images, since this project can't push files into another project.
4. Make no changes to the app and don't publish.

## Optional (only if you want stable public image URLs)

To give each image its own address on newlook.stormbuddy.co, I'd add the PNGs to the app's public files and publish. That counts as an app change, so it's left out unless you approve it.
