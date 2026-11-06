import { describe, expect, it } from 'vitest';
import { HARBORSHIELD_CONNECTION, outreachEligibility, type OutreachGate } from './harborshield-monitoring';
const valid: OutreachGate = { subscribed: true, enrolled: true, monitoring: true, consent: { call: true, sms: true, email: true }, identityVerified: true, deliveryEnabled: true };
describe('First on the Door permissions', () => {
  it('requires optional verified roofer subscription', () => expect(outreachEligibility({ ...valid, subscribed: false }, 'call').allowed).toBe(false));
  it('requires enrolled homeowner', () => expect(outreachEligibility({ ...valid, enrolled: false }, 'sms').allowed).toBe(false));
  it('requires monitoring consent', () => expect(outreachEligibility({ ...valid, monitoring: false }, 'email').allowed).toBe(false));
  it.each(['call', 'sms', 'email'] as const)('requires applicable %s permission, not another channel', channel => {
    expect(outreachEligibility({ ...valid, consent: { ...valid.consent, [channel]: false } }, channel).allowed).toBe(false);
  });
  it('allows eligibility only with every prerequisite', () => expect(outreachEligibility(valid, 'sms').allowed).toBe(true));
  it('does not connect an unverified portal', () => expect(outreachEligibility({ ...valid, identityVerified: false }, 'email').allowed).toBe(false));
  it('disables all outbound delivery during verification', () => {
    expect(HARBORSHIELD_CONNECTION.outboundEnabled).toBe(false);
    expect(HARBORSHIELD_CONNECTION.productionUrl).toBeNull();
    expect(outreachEligibility({ ...valid, deliveryEnabled: HARBORSHIELD_CONNECTION.outboundEnabled }, 'call').allowed).toBe(false);
  });
});