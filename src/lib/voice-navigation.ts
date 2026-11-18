export type VoiceNavigationProvider = "google" | "waze";
export type VoiceNavigationPreview = { token: string; destination: string; customer: string; google: string; waze: string };

let pending: VoiceNavigationPreview | null = null;

export function previewVoiceNavigation(preview: VoiceNavigationPreview) {
  pending = preview;
  return preview;
}

/** A navigation event is accepted only for the latest server-issued preview token. */
export function consumeVoiceNavigation(token: string, provider: VoiceNavigationProvider) {
  if (!pending || pending.token !== token) return null;
  const url = pending[provider];
  const destination = pending.destination;
  pending = null;
  return { url, destination };
}

export function currentVoiceNavigationPreview() {
  return pending;
}

export function clearVoiceNavigation() {
  pending = null;
}
