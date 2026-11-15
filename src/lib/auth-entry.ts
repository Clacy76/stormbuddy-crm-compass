export function safeAuthDestination(value: unknown): string {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") ? value : "/dashboard";
}

function normalizedEmail(email: string): string {
  const value = email.trim().toLowerCase();
  if (value.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw new Error("Enter a valid email address.");
  return value;
}

/** Password sign-in never creates an account or grants company/platform access. */
export function passwordSignInRequest(email: string, password: string) {
  if (!password) throw new Error("Enter your password.");
  return { email: normalizedEmail(email), password };
}

/** Initial password setup is available only after an authenticated invitation/recovery flow. */
export function validateNewPassword(password: string, confirmation: string): string {
  if (password.length < 8) throw new Error("Use at least 8 characters for your password.");
  if (password.length > 72) throw new Error("Use no more than 72 characters for your password.");
  if (password !== confirmation) throw new Error("The passwords do not match.");
  return password;
}

/** Main email-link entry is existing-account only; authorized invitations use their verified server path. */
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

/** Google returns to the public auth page with only a sanitized same-origin destination. */
export function googleOAuthRedirect(origin: string, redirect: unknown) {
  const redirectTo = new URL("/auth", origin);
  redirectTo.searchParams.set("redirect", safeAuthDestination(redirect));
  return redirectTo.toString();
}

/** Recovery never creates an account and returns only to the public password-setup page. */
export function passwordRecoveryRequest(email: string, origin: string) {
  return {
    email: normalizedEmail(email),
    options: { redirectTo: new URL("/reset-password", origin).toString() },
  } as const;
}

export type AuthorizedInviteDestination = { kind: "team" | "platform" | "homeowner" | "room"; token: string };

export function authorizedInviteDestination(value: string): AuthorizedInviteDestination | null {
  const match = /^\/(team-invite|admin-invite)\/([A-Fa-f0-9]{64})$/.exec(value);
  if (match) return { kind: match[1] === "team-invite" ? "team" : "platform", token: match[2]! };
  const project = /^\/join\/([A-Fa-f0-9]{48})(\?room=1)?$/.exec(value);
  if (project) return { kind: project[2] ? "room" : "homeowner", token: project[1]! };
  return null;
}
