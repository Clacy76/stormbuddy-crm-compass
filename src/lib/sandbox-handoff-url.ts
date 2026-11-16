export interface SandboxHandoffLocation {
  pathname: string;
  search: string;
  hash: string;
}

/** Keep the signed website handoff in the return query so a new browser tab can recover it. */
export function sandboxHandoffEmailRedirect(origin: string, token: string) {
  const url = new URL("/sandbox/handoff", origin);
  url.searchParams.set("handoff", token);
  return url.toString();
}

/**
 * Capture only the handoff's explicit query/hash keys. Auth's access_token is
 * unrelated and must remain available for the auth client to finish sign-in.
 */
export function captureSandboxHandoffLocation(location: SandboxHandoffLocation) {
  const search = new URLSearchParams(location.search);
  const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
  const token = search.get("handoff") ?? hash.get("token");
  search.delete("handoff");
  hash.delete("token");
  const searchText = search.toString();
  const hashText = hash.toString();
  return {
    token,
    cleanUrl: `${location.pathname}${searchText ? `?${searchText}` : ""}${hashText ? `#${hashText}` : ""}`,
  };
}
