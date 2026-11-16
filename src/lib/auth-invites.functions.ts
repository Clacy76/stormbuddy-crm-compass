import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { normalizeTeamEmail, PUBLIC_APP_ORIGIN, teamInviteStatus } from "./team-invites";

const input = z.object({
  kind: z.enum(["team", "platform", "homeowner", "room"]),
  token: z.string().regex(/^(?:[A-Fa-f0-9]{48}|[A-Fa-f0-9]{64})$/),
  email: z.string().trim().email().max(320),
});

const FAILURE = "We could not send a sign-in link for that invitation and email. Check the details or ask the administrator for a new invitation.";

async function sha256Hex(value: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Public only in the sense that no session is needed: a valid email-bound invitation is required. */
export const requestAuthorizedInviteLink = createServerFn({ method: "POST" })
  .inputValidator((value) => input.parse(value))
  .handler(async ({ data }) => {
    const email = normalizeTeamEmail(data.email);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let authorized = false;

    if (data.kind === "team") {
      const { data: invite, error } = await supabaseAdmin.from("company_invites").select("email, used_at, revoked_at, expires_at").eq("code", data.token.toUpperCase()).maybeSingle();
      if (error) console.error("Team invitation sign-in validation failed", error.message);
      authorized = Boolean(invite && !error && normalizeTeamEmail(invite.email ?? "") === email && teamInviteStatus(invite) === "pending");
    } else if (data.kind === "platform") {
      const tokenHash = await sha256Hex(data.token);
      const { data: invite, error } = await supabaseAdmin.from("platform_admin_invites").select("email, accepted_at, revoked_at, expires_at").eq("token_hash", tokenHash).maybeSingle();
      if (error) console.error("Administrator invitation sign-in validation failed", error.message);
      authorized = Boolean(invite && !error && normalizeTeamEmail(invite.email ?? "") === email && !invite.accepted_at && !invite.revoked_at && Date.parse(invite.expires_at) > Date.now());
    } else if (data.kind === "homeowner") {
      const tokenHash = await sha256Hex(data.token);
      const { data: invite, error } = await supabaseAdmin.from("homeowner_links").select("email, accepted_at, revoked_at, expires_at").eq("token_hash", tokenHash).maybeSingle();
      if (error) console.error("Homeowner invitation sign-in validation failed", error.message);
      authorized = Boolean(invite && !error && normalizeTeamEmail(invite.email) === email && !invite.accepted_at && !invite.revoked_at && Date.parse(invite.expires_at) > Date.now());
    } else {
      const tokenHash = await sha256Hex(data.token);
      const { data: invite, error } = await supabaseAdmin.from("room_members").select("email, joined_at, revoked_at, expires_at").eq("token_hash", tokenHash).maybeSingle();
      if (error) console.error("Project-room invitation sign-in validation failed", error.message);
      authorized = Boolean(invite && !error && normalizeTeamEmail(invite.email) === email && !invite.joined_at && !invite.revoked_at && Date.parse(invite.expires_at ?? "") > Date.now());
    }

    if (!authorized) return { ok: false, message: FAILURE };

    const url = process.env["SUPABASE_URL"];
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
    if (!url || !key) {
      console.error("Invitation sign-in auth configuration is unavailable");
      return { ok: false, message: FAILURE };
    }
    const auth = createClient(url, key, {
      auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
      global: { fetch: (request, init) => {
        const headers = new Headers(typeof Request !== "undefined" && request instanceof Request ? request.headers : undefined);
        if (init?.headers) new Headers(init.headers).forEach((value, name) => headers.set(name, value));
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(request, { ...init, headers });
      } },
    });
    const origin = PUBLIC_APP_ORIGIN;
    const path = data.kind === "team" ? "/team-invite/" : data.kind === "platform" ? "/admin-invite/" : "/join/";
    const suffix = data.kind === "room" ? "?room=1" : "";
    const { error } = await auth.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: true, emailRedirectTo: `${origin}${path}${data.token}${suffix}` },
    });
    if (error) {
      console.error("Authorized invitation email was not accepted", error.message);
      return { ok: false, message: FAILURE };
    }
    return { ok: true, message: "Check your email for the secure invitation sign-in link. It expires and works only once." };
  });
