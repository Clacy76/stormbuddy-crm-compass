import { describe, expect, it } from 'vitest';
import { coreStormFeatures, HARBORSHIELD_CONNECTION, inQuietHours, outreachEligibility, type OutreachGate } from './harborshield-monitoring';
const valid: OutreachGate = { subscribed: true, enrolled: true, monitoring: true, consent: { call: true, sms: true, email: true, portal: true }, identityVerified: true, deliveryEnabled: true, legalConsent: true, contactVerified: true, optedOut: false, quietHours: false, budgetRemaining: 1, duplicate: false };
describe('First on the Door permissions', () => {
  it('requires optional verified roofer subscription', () => expect(outreachEligibility({ ...valid, subscribed: false }, 'call').allowed).toBe(false));
  it('requires enrolled homeowner', () => expect(outreachEligibility({ ...valid, enrolled: false }, 'sms').allowed).toBe(false));
  it('requires monitoring consent', () => expect(outreachEligibility({ ...valid, monitoring: false }, 'email').allowed).toBe(false));
  it.each(['call', 'sms', 'email', 'portal'] as const)('requires applicable %s permission, not another channel', channel => {
    expect(outreachEligibility({ ...valid, consent: { ...valid.consent, [channel]: false } }, channel).allowed).toBe(false);
  });
  it('allows eligibility only with every prerequisite', () => expect(outreachEligibility(valid, 'sms').allowed).toBe(true));
  it('keeps all four Core features independent of premium enrollment', () => expect(coreStormFeatures()).toEqual(['storm_tracking', 'canvassing', 'roofer_property_alerts', 'manual_follow_up']));
  it('blocks unreviewed consent', () => expect(outreachEligibility({ ...valid, legalConsent: false }, 'call').allowed).toBe(false));
  it('blocks unverified contacts', () => expect(outreachEligibility({ ...valid, contactVerified: false }, 'email').allowed).toBe(false));
  it('honors opt-out', () => expect(outreachEligibility({ ...valid, optedOut: true }, 'sms').allowed).toBe(false));
  it('blocks during quiet hours', () => expect(outreachEligibility({ ...valid, quietHours: true }, 'call').allowed).toBe(false));
  it('blocks exhausted budget', () => expect(outreachEligibility({ ...valid, budgetRemaining: 0 }, 'email').allowed).toBe(false));
  it('blocks duplicate storm actions', () => expect(outreachEligibility({ ...valid, duplicate: true }, 'portal').allowed).toBe(false));
  it('respects overnight quiet hours in homeowner timezone', () => {
    expect(inQuietHours(new Date('2026-11-06T04:00:00Z'), 'America/Chicago', 21, 8)).toBe(true);
    expect(inQuietHours(new Date('2026-11-06T14:00:00Z'), 'America/Chicago', 21, 8)).toBe(false);
  });
  it('fails closed on unknown timezone', () => expect(inQuietHours(new Date(), 'invalid', 21, 8)).toBe(true));
  it('does not connect an unverified portal', () => expect(outreachEligibility({ ...valid, identityVerified: false }, 'email').allowed).toBe(false));
  it('disables all outbound delivery during verification', () => {
    expect(HARBORSHIELD_CONNECTION.outboundEnabled).toBe(false);
    expect(HARBORSHIELD_CONNECTION.productionUrl).toBeNull();
    expect(outreachEligibility({ ...valid, deliveryEnabled: HARBORSHIELD_CONNECTION.outboundEnabled }, 'call').allowed).toBe(false);
  });
});