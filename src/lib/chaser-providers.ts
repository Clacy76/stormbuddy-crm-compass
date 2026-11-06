import { SEVERE_STREAMING } from "@/lib/severe-streaming";

export interface ChaserProvider {
  id: string; name: string; url: string; termsUrl: string; note: string;
  video: { approved: false; embedUrl: null };
  gps: { approved: false; apiUrl: null };
}

/** Public destinations only; approval must be evidenced before any player or GPS adapter is added. */
export const CHASER_PROVIDERS: ChaserProvider[] = [
  { id: "severe-studios", name: "Severe Studios", url: "https://www.severestudios.com/livechase/", termsUrl: SEVERE_STREAMING.offeringUrl, note: "SevereStreaming API is advertised for websites/mobile apps, with Live ChaseCam GPS and chaser phone updates. Connection pending provider access.", video: { approved: false, embedUrl: null }, gps: { approved: false, apiUrl: null } },
  { id: "spotter-network", name: "Spotter Network", url: "https://spotternetwork.org/pages/map", termsUrl: "https://spotternetwork.org/pages/terms-of-use", note: "Spotter map and reports. Commercial position-feed use requires a separate agreement.", video: { approved: false, embedUrl: null }, gps: { approved: false, apiUrl: null } },
  { id: "highways-hailstones", name: "Highways & Hailstones", url: "https://live.highwaysandhailstones.com/", termsUrl: "https://highwaysandhailstones.com/terms-of-use/", note: "Live map and chaser profiles on the provider website. External content display requires written consent.", video: { approved: false, embedUrl: null }, gps: { approved: false, apiUrl: null } },
  { id: "weather-tv", name: "WeatherTV", url: "https://watchweathertv.com/", termsUrl: "https://www.watchweathertv.com/privacy.html", note: "Provider viewing app. No approved external player or chaser-location interface has been supplied.", video: { approved: false, embedUrl: null }, gps: { approved: false, apiUrl: null } },
];