/** Generic CRM company invitations never route through a supplier sandbox. */
export function genericCompanyInviteRequest(code: string) {
  const normalized = code.trim();
  if (!normalized) throw new Error("Enter your company invite code.");
  return { rpc: "accept_invite" as const, args: { _code: normalized } };
}
