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

- [NWS API documentation](https://www.weather.gov/documentation/services-web-api): existing active severe alerts with issued/onset/expiry times and official UGC state codes. Poll every two minutes; errors and empty results are distinguished.
- [NOAA SPC reports](https://www.spc.noaa.gov/climo/reports/): observed timestamps derive from the actual 12Z–12Z convective day, not fetch time. Poll every five minutes. Selected-state, hail/wind/tornado and hail-size filters reuse the current center controls.
- Official-feed observations exclude simulations and MRMS estimates. Existing map, leads, radar, monitoring, history and canvassing remain.
- Geographic filtering currently supports U.S. state codes, not provider chaser location or live GPS.
- No database changes, new subscriptions, private credentials or publication.