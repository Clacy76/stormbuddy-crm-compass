import { describe, expect, it } from 'vitest';
import { platformPlans } from './platform-plans';
describe('owner-approved Core price', () => {
  it('keeps Core at 249 per month without inventing a premium price', () => {
    expect(platformPlans[0].monthlyPrice).toBe(249);
    expect(platformPlans).toHaveLength(1);
  });
});