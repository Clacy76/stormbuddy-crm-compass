# Live Storm Chasers — CRM Compass access audit

Implemented inside the existing `/dashboard/storm`, not another CRM or map. Official weather uses the existing NOAA SPC and NWS functions; the provider directory contains public outbound links only. Reviewed November 6, 2026.

## Provider access

| Provider | Allowed now | Blocker for in-app video / GPS |
| --- | --- | --- |
| Spotter Network | Official activity map link | [Terms §1](https://spotternetwork.org/pages/terms-of-use) restrict default use to personal/non-commercial; commercial display/redistribution requires a separate agreement. [Published feeds](https://www.spotternetwork.org/feeds.php) are not a commercial license. |
| Severe Studios | Official livechase link | [Commercial API offering](https://www.severestudios.com/storm-chasing-media-services-coverage) supports licensed website/mobile integration and GPS, but approved endpoints, documentation and permission were not supplied. [Terms](https://www.severestudios.com/tos/). Contact info@severestudios.com. |
| Highways & Hailstones | Official live-map link | [Terms](https://highwaysandhailstones.com/terms-of-use/) require written consent for external display; no approved GPS API docs found. Contact support@highwaysandhailstones.com. |
| WeatherTV | Official viewing-app link | [Operator policy](https://www.watchweathertv.com/privacy.html) describes its own YouTube embeds, not a sublicense or external WeatherTV player/API. Contact contact@altruisticapps.com. |

No reviewed provider supplied blanket commercial embed permission or approved embed code. No iframes, video URLs, location feeds, keys, live statuses, scraping or copied chaser directories were added. Before enabling a provider: obtain written commercial video/GPS rights, approved player/API documentation, auth procedure, attribution, retention/polling limits and costs for owner approval.

## Official weather

### Severe Studios priority access update

The supplied [official page](https://www.severestudios.com/storm-chasing-media-services-coverage/) was fetched directly through the website reader and confirms SevereStreaming API for website/mobile integration, Live ChaseCam real-time GPS and chaser phone updates. Public research still found no authorized base URL, endpoints, player specification, credential names or authentication flow. Workspace connectors and configured secret names contain no SevereStreaming access.

Severe Studios now appears first in Live Storm Chasers, labeled priority, with an authorized-user link to existing `/dashboard/integrations`. That page shows **Connection pending provider access**, official contact/offering/terms links, a copyable access-request checklist and honest unknown auth/credential fields. `src/lib/severe-streaming.ts` holds non-secret pending configuration with null endpoint/auth/embed values; no executable API adapter or provider calls were added. Exact credentials cannot be named until the provider supplies its auth specification; no API key, client ID/secret or website login is guessed.

Request commercial video/GPS/phone-update permission, API/player docs, exact credential names/auth/issuance/scopes, observation/availability schema, domain approval, retention/polling/attribution rules and pricing. Private credentials are added only after provider approval in Project Settings → Secrets. No licensing request was sent automatically and no paid service was enabled.

#### Priority update A–J report

- **A:** Severe Studios first/priority in LiveStormChasers; SevereStreamingAccess section on existing integrations page; severe-streaming.ts pending configuration and tests; route-specific metadata.
- **B:** Reused provider directory, current admin integration permission gate, design-system controls, Storm Center and map.
- **C:** No database/auth changes or secrets stored.
- **D:** Official offering/contact/terms links and copyable request work; no licensed API/playback/GPS connection is claimed.
- **E:** 24 tests passed; signed-in desktop/mobile first-provider → requirements → copy → Storm Center return verified. Latest build OK; no runtime errors on final reproduction.
- **F:** PASS for priority/pending-access flow; API/GPS/video NOT VERIFIED and disabled.
- **G:** Provider has not supplied authorized endpoints, approved player, exact auth/credential specification or commercial permission; no relevant workspace connector or secret exists. Exact credentials remain unknown rather than fabricated.
- **H:** Navigation test reproduced a delayed Leaflet zoom callback after map teardown; programmatic recenter/initial fit now avoid animation. Manual zoom/playback remain.
- **I:** Preview only; not published, no provider requests automatically sent and no paid services enabled.
- **J:** Use Request provider access or Copy access request; obtain licensing/docs/credentials and owner cost approval before adapter implementation.

- [NWS API documentation](https://www.weather.gov/documentation/services-web-api): existing active severe alerts with issued/onset/expiry times and official UGC state codes. Poll every two minutes; errors and empty results are distinguished.
- [NOAA SPC reports](https://www.spc.noaa.gov/climo/reports/): observed timestamps derive from the actual 12Z–12Z convective day, not fetch time. Poll every five minutes. Selected-state, hail/wind/tornado and hail-size filters reuse the current center controls.
- Official-feed observations exclude simulations and MRMS estimates. Existing map, leads, radar, monitoring, history and canvassing remain.
- Geographic filtering currently supports U.S. state codes, not provider chaser location or live GPS.
- No database changes, new subscriptions, private credentials or publication.

## A–J Development Report

- **A — Changes:** Added LiveStormChasers.tsx and OfficialStormFeed.tsx inside dashboard.storm.tsx; chaser-providers.ts defines only official outbound destinations. storm-sources.ts adds pure state/hazard/hail filters and observed-time normalization. noaa.ts/noaa.functions.ts retain source timestamps, UGC state codes and explicit convective dates. Added two test files, compliance memory, AGENTS rule and roadmap entries.
- **B — Reused:** Existing Storm Center, StormMap, NWS/SPC server functions, React Query keys, filters, map focus and design-system controls. No duplicate center or chaser database.
- **C — Database:** No schema, rows, permissions or authentication changes.
- **D — Integrations:** Existing official NOAA endpoints remain functional. Four provider destinations and permission references added; no commercial video/GPS ingestion enabled.
- **E — Tests:** 33 tests passed across storm-sources, chaser-providers, storm-watch, storm-activity, storm-history, mrms and hail-colors. Signed-in desktop and 390px mobile checks passed: four official links, no provider iframes, Oklahoma state filter, real May 18 NOAA records (seven matching observations), full observation timestamps, report location action on existing map, all-hazards-off empty state. No runtime errors. Latest build OK.
- **F — QC:** PASS for allowed weather/directory integration; NOT VERIFIED for unconnected video/GPS and nonempty current NWS alert rendering.
- **G — Known limits:** NWS and current SPC returned successful empty responses during verification, not a fabricated active storm status. Alert state matching uses official UGC codes. Geographic filtering does not filter separate MRMS radar cells or provider websites. Historical SPC observations remain separate from current NWS warnings/radar. Provider playback/access can change independently.
- **H — Risks:** Shared SPC function now uses explicit convective-day URLs, with tested UTC rollover; existing fields retained. NWS response includes additional optional fields. No destructive change.
- **I — Readiness:** Allowed integrations implemented in preview only; not published. Commercial in-app video/GPS is not release-ready without provider licensing and documentation.
- **J — Next action:** Review this CRM Storm Center. For video/GPS, request written provider approval and approved interface documentation; SevereStudios advertises a commercial integration path. Provider costs require owner approval before connection.