export interface ChaserProvider {
  id: string; name: string; url: string; termsUrl: string; note: string;
  video: { approved: false; embedUrl: null };
  gps: { approved: false; apiUrl: null };
}

/** Public destinations only; approval must be evidenced before any player or GPS adapter is added. */
export const CHASER_PROVIDERS: ChaserProvider[] = [
  { id: "spotter-network", name: "Spotter Network", url: "https://spotternetwork.org/pages/map", termsUrl: "https://spotternetwork.org/pages/terms-of-use", note: "Spotter map and reports. Commercial position-feed use requires a separate agreement.", video: { approved: false, embedUrl: null }, gps: { approved: false, apiUrl: null } },
  { id: "severe-studios", name: "Severe Studios", url: "https://www.severestudios.com/livechase/", termsUrl: "https://www.severestudios.com/storm-chasing-media-services-coverage", note: "Provider offers licensed video and GPS integration; agreement and approved interface documentation required.", video: { approved: false, embedUrl: null }, gps: { approved: false, apiUrl: null } },
  { id: "highways-hailstones", name: "Highways & Hailstones", url: "https://live.highwaysandhailstones.com/", termsUrl: "https://highwaysandhailstones.com/terms-of-use/", note: "Live map and chaser profiles on the provider website. External content display requires written consent.", video: { approved: false, embedUrl: null }, gps: { approved: false, apiUrl: null } },
  { id: "weather-tv", name: "WeatherTV", url: "https://watchweathertv.com/", termsUrl: "https://www.watchweathertv.com/privacy.html", note: "Provider viewing app. No approved external player or chaser-location interface has been supplied.", video: { approved: false, embedUrl: null }, gps: { approved: false, apiUrl: null } },
];