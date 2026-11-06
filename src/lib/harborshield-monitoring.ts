export type OutreachChannel = 'call' | 'sms' | 'email';
export type OutreachGate = { subscribed: boolean; enrolled: boolean; monitoring: boolean; consent: Record<OutreachChannel, boolean>; identityVerified: boolean; deliveryEnabled: boolean };
/** Fail closed: this is eligibility, not an outbound dispatcher. */
export function outreachEligibility(gate: OutreachGate, channel: OutreachChannel) {
  const reasons: string[] = [];
  if (!gate.subscribed) reasons.push('Verified First on the Door subscription required');
  if (!gate.enrolled) reasons.push('Active homeowner enrollment required');
  if (!gate.monitoring) reasons.push('Property monitoring consent required');
  if (!gate.consent[channel]) reasons.push(`${channel} permission required`);
  if (!gate.identityVerified) reasons.push('HarborShield production identity not verified');
  if (!gate.deliveryEnabled) reasons.push('Outbound delivery disabled during verification');
  return { allowed: reasons.length === 0, reasons };
}
export const HARBORSHIELD_CONNECTION = {
  status: 'Portal project confirmed · connection pending credentials',
  productionUrl: null,
  outboundEnabled: false,
  candidateProjectId: 'e525c3b1-773f-4a1f-ae4e-6070c024443c',
  projectConfirmed: true,
} as const;
export const MONITORING_DISCLOSURE = 'monitoring-v1';