/** Advertised API, pending provider-issued authorization and documentation. */
export const SEVERE_STREAMING = {
  providerId: "severe-studios", priority: true,
  status: "Connection pending provider access",
  offeringUrl: "https://www.severestudios.com/storm-chasing-media-services-coverage/",
  contactUrl: "https://www.severestudios.com/contact",
  termsUrl: "https://www.severestudios.com/tos/",
  apiBaseUrl: null, authMethod: null, credentialNames: null, approvedEmbedUrl: null, licensed: false,
  requirements: [
    { title: "Commercial permission", detail: "Written CRM website/mobile rights for video, GPS and any chaser phone updates; approved price, attribution and retention limits." },
    { title: "Official API and player documentation", detail: "Approved base URL/version, playback/GPS schemas, observation times, availability rules, embed or SDK and allowed domains." },
    { title: "Provider-issued credentials", detail: "Exact credential names and authentication method are not publicly documented or supplied. Request issuance instructions, required credentials and scopes. Website login is not assumed to grant API access." },
  ],
} as const;

export const canConnectSevereStreaming = () => Boolean(SEVERE_STREAMING.licensed && SEVERE_STREAMING.apiBaseUrl && SEVERE_STREAMING.authMethod && SEVERE_STREAMING.credentialNames);
export const SEVERE_ACCESS_REQUEST = "Please provide SevereStreaming API commercial access for StormBuddy CRM Compass at https://newlook.stormbuddy.co: video/GPS/phone-update rights, approved API and player documentation, exact authentication and credential names/issuance/scopes, observation timestamps, domain approval, attribution, polling/retention rules and pricing. No redistribution before approval.";