export function safeAuthDestination(value: unknown): string {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") ? value : "/dashboard";
}

/** Browser-only sign-in request: no password or third-party identity provider. */
export function emailMagicLinkRequest(email: string, origin: string, redirect: unknown) {
  const normalizedEmail = email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) throw new Error("Enter a valid email address.");
  const emailRedirectTo = new URL("/auth", origin);
  emailRedirectTo.searchParams.set("redirect", safeAuthDestination(redirect));
  return {
    email: normalizedEmail,
    options: {
      shouldCreateUser: true,
      emailRedirectTo: emailRedirectTo.toString(),
    },
  } as const;
}
