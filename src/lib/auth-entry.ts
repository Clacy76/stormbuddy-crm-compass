export function safeAuthDestination(value: unknown): string {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") ? value : "/dashboard";
}

function normalizedEmail(email: string): string {
  const value = email.trim().toLowerCase();
  if (value.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw new Error("Enter a valid email address.");
  return value;
}

/** Main entry is existing-account only; authorized invitations use their verified server path. */
export function emailMagicLinkRequest(email: string, origin: string, redirect: unknown) {
  const emailRedirectTo = new URL("/auth", origin);
  emailRedirectTo.searchParams.set("redirect", safeAuthDestination(redirect));
  return {
    email: normalizedEmail(email),
    options: {
      shouldCreateUser: false,
      emailRedirectTo: emailRedirectTo.toString(),
    },
  } as const;
}

/** Recovery never creates an account and returns only to the public password-setup page. */
export function passwordRecoveryRequest(email: string, origin: string) {
  return {
    email: normalizedEmail(email),
    options: { redirectTo: new URL("/reset-password", origin).toString() },
  } as const;
}

export type AuthorizedInviteDestination = { kind: "team" | "platform"; token: string };

export function authorizedInviteDestination(value: string): AuthorizedInviteDestination | null {
  const match = /^\/(team-invite|admin-invite)\/([A-Fa-f0-9]{64})$/.exec(value);
  if (!match) return null;
  return { kind: match[1] === "team-invite" ? "team" : "platform", token: match[2]! };
}
