export type OutreachChannel = 'call' | 'sms' | 'email' | 'portal';
export type OutreachGate = { subscribed: boolean; enrolled: boolean; monitoring: boolean; consent: Record<OutreachChannel, boolean>; identityVerified: boolean; deliveryEnabled: boolean; legalConsent: boolean; contactVerified: boolean; optedOut: boolean; quietHours: boolean; budgetRemaining: number; duplicate: boolean };
export const CORE_STORM_FEATURES = ['storm_tracking', 'canvassing', 'roofer_property_alerts', 'manual_follow_up'] as const;
export function coreStormFeatures() { return CORE_STORM_FEATURES; }
/** Invalid timezone/schedule fails closed; equal endpoints mean all-day quiet. */
export function inQuietHours(now: Date, timezone: string, start: number, end: number) {
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < 0 || start > 23 || end > 23) return true;
  try {
    const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: timezone, hour: 'numeric', hourCycle: 'h23' }).format(now));
    return start === end || (start < end ? hour >= start && hour < end : hour >= start || hour < end);
  } catch { return true; }
}
/** Fail closed: this is eligibility, not an outbound dispatcher. */
export function outreachEligibility(gate: OutreachGate, channel: OutreachChannel) {
  const reasons: string[] = [];
  if (!gate.subscribed) reasons.push('Verified First on the Door subscription required');
  if (!gate.enrolled) reasons.push('Active homeowner enrollment required');
  if (!gate.monitoring) reasons.push('Property monitoring consent required');
  if (!gate.consent[channel]) reasons.push(`${channel} permission required`);
  if (!gate.legalConsent) reasons.push('Legally reviewed channel consent evidence required');
  if (!gate.contactVerified) reasons.push('Verified channel contact required');
  if (gate.optedOut) reasons.push('Homeowner opted out');
  if (gate.quietHours) reasons.push('Homeowner quiet hours');
  if (!Number.isFinite(gate.budgetRemaining) || gate.budgetRemaining <= 0) reasons.push('Approved usage budget unavailable or exhausted');
  if (gate.duplicate) reasons.push('Duplicate storm action');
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