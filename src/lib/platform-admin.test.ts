import { describe, expect, it } from 'vitest';
import { canOpenPlatformCrm, canReadPlatform, canManagePlatform, platformInviteLink, platformInviteStatus, requirePlatformSuperAdmin, signedInDestination, summarizeStatuses } from './platform-admin';
describe('platform access', () => {
  it('uses the canonical live origin for copied administrator invitations', () => {
    expect(platformInviteLink('AB'.repeat(32))).toBe(`https://newlook.stormbuddy.co/admin-invite/${'AB'.repeat(32)}`);
    expect(platformInviteLink('AB'.repeat(32))).not.toMatch(/localhost|id-preview/);
  });
  it('owner and company admin are not platform administrators', () => { expect(canReadPlatform('owner')).toBe(false); expect(canManagePlatform('admin')).toBe(false); });
  it('partners read analytics but cannot manage access', () => { expect(canReadPlatform('partner')).toBe(true); expect(canManagePlatform('partner')).toBe(false); });
  it('super admins can manage access', () => expect(canManagePlatform('super_admin')).toBe(true));
  it('allows a verified platform super admin to open provider diagnostics', async () => {
    const context = { supabase: { rpc: async () => ({ data: true, error: null }) } };
    await expect(requirePlatformSuperAdmin(context)).resolves.toBeUndefined();
  });
  it('denies provider diagnostics to company owners, admins and reps without a platform super-admin role', async () => {
    const context = { supabase: { rpc: async () => ({ data: false, error: null }) } };
    await expect(requirePlatformSuperAdmin(context)).rejects.toThrow('Platform Super Admin access required');
    expect(canManagePlatform('owner')).toBe(false);
    expect(canManagePlatform('admin')).toBe(false);
    expect(canManagePlatform('salesperson')).toBe(false);
  });
  it('fails provider diagnostics closed when platform-role verification fails', async () => {
    const context = { supabase: { rpc: async () => ({ data: null, error: new Error('unavailable') }) } };
    await expect(requirePlatformSuperAdmin(context)).rejects.toThrow('Platform Super Admin access required');
  });
  it('only super admins can open an owner CRM workspace', () => {
    expect(canOpenPlatformCrm('super_admin')).toBe(true);
    expect(canOpenPlatformCrm('partner')).toBe(false);
    expect(canOpenPlatformCrm('owner')).toBe(false);
    expect(canOpenPlatformCrm(null)).toBe(false);
  });
  it('missing roles deny access', () => expect(canReadPlatform(null)).toBe(false));
  it('counts actual statuses without fabricated successes', () => expect(summarizeStatuses([{status:'failed'},{status:'failed'},{status:'queued'}])).toEqual({failed:2,queued:1}));
  it('routes platform-only partners to administration instead of company approval', () => {
    expect(signedInDestination('/dashboard', 'super_admin', 0)).toBe('/super-admin');
    expect(signedInDestination('/dashboard', 'partner', 0)).toBe('/super-admin');
  });
  it('preserves explicit destinations and normal company access', () => {
    expect(signedInDestination('/dashboard/leads', 'super_admin', 0)).toBe('/dashboard/leads');
    expect(signedInDestination('/dashboard', 'super_admin', 2)).toBe('/dashboard');
    expect(signedInDestination('/dashboard', null, 0)).toBe('/dashboard');
  });
  it('opens a paid company membership without requiring a platform role', () => {
    expect(signedInDestination('/dashboard', null, 1)).toBe('/dashboard');
  });
  it('does not treat revoked, accepted or expired invitations as pending', () => {
    const future = '2026-11-21T00:00:00Z';
    const now = new Date('2026-11-15T00:00:00Z');
    expect(platformInviteStatus({accepted_at:null,revoked_at:null,expires_at:future},now)).toBe('pending');
    expect(platformInviteStatus({accepted_at:'2026-11-14T00:00:00Z',revoked_at:null,expires_at:future},now)).toBe('accepted');
    expect(platformInviteStatus({accepted_at:null,revoked_at:'2026-11-14T00:00:00Z',expires_at:future},now)).toBe('revoked');
    expect(platformInviteStatus({accepted_at:null,revoked_at:null,expires_at:'2026-11-14T00:00:00Z'},now)).toBe('expired');
  });
});