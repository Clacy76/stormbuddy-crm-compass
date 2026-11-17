/** Safe, actionable measurement provider failures. Raw provider responses stay in server logs. */
export function measurementProviderError(operation: string, status: number, body: string): string {
  let reason = "";
  try {
    const parsed = JSON.parse(body) as { error?: { details?: { reason?: string }[] } };
    reason = parsed.error?.details?.find((detail) => detail.reason)?.reason ?? "";
  } catch { /* Provider bodies are diagnostic only. */ }

  if (status === 401) return `${operation} failed (401): Google rejected the measurement connection. The owner must check the connected server credentials; no measurement was saved.`;
  if (status === 403 && reason === "API_KEY_HTTP_REFERRER_BLOCKED") return "The Google server key has website restrictions. Set its application restrictions to None or IP addresses; keep browser keys website-restricted.";
  if (status === 403 && reason === "API_KEY_SERVICE_BLOCKED") return "The Google server key does not allow this API. Enable the required Geocoding/Solar API and add it to the server key's allowed APIs.";
  if (status === 403) return "Google denied the measurement request (403). Check the server key's API and application restrictions; no measurement was saved.";
  if (status === 400) return `${operation} failed (400): Google rejected the address or request. Check the full street address; no measurement was saved.`;
  if (status === 429) return `${operation} failed (429): the measurement provider quota or rate limit was reached. Wait before retrying; no measurement was saved.`;
  return `${operation} failed (${status}). No measurement was saved; try again after the provider recovers.`;
}
