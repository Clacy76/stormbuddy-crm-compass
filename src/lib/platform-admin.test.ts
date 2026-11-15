import { describe, expect, it } from 'vitest';
import { canReadPlatform, canManagePlatform, platformInviteStatus, signedInDestination, summarizeStatuses } from './platform-admin';
describe('platform access', () => {
  it('owner and company admin are not platform administrators', () => { expect(canReadPlatform('owner')).toBe(false); expect(canManagePlatform('admin')).toBe(false); });
  it('partners read analytics but cannot manage access', () => { expect(canReadPlatform('partner')).toBe(true); expect(canManagePlatform('partner')).toBe(false); });
  it('super admins can manage access', () => expect(canManagePlatform('super_admin')).toBe(true));
  it('missing roles deny access', () => expect(canReadPlatform(null)).toBe(false));
  it('counts actual statuses without fabricated successes', () => expect(summarizeStatuses([{status:'failed'},{status:'failed'},{status:'queued'}])).toEqual({failed:2,queued:1}));
});