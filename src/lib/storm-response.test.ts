import { describe, expect, it } from 'vitest';
import { PROPOSED_RESPONSE_TIERS, responseReceiptSchema, responseEnvelopeSchema, tierAllows, workflowSchema, responseDraft } from './storm-response';
const uuid = '11111111-1111-4111-8111-111111111111';
const receipt = { schema_version: 2, event_id: uuid, company_id: uuid, property_id: uuid, binding_id: uuid, response_id: uuid, external_customer_id: 'crm:fixture', version: 1, provider_kind: 'contractor', source_project_id: 'e525c3b1-773f-4a1f-ae4e-6070c024443c', type: 'message.status', payload: { status: 'received', remote_record_id: 'remote-fixture' } };
describe('coordinated contractor response', () => {
  it('retains proposed prices only', () => expect(PROPOSED_RESPONSE_TIERS.map(t => t.proposedMonthlyPrice)).toEqual([99, 199, 299]));
  it('99 tier excludes SMS and calls', () => { expect(tierAllows('email','email')).toBe(true); expect(tierAllows('email','sms')).toBe(false); expect(tierAllows('email','call')).toBe(false); });
  it('199 tier permits SMS but not calls or booking', () => { expect(tierAllows('sms','sms')).toBe(true); expect(tierAllows('sms','call')).toBe(false); expect(tierAllows('sms','portal',true)).toBe(false); });
  it('299 tier permits calls and booking', () => expect(tierAllows('voice','call',true)).toBe(true));
  it('unknown tier fails closed', () => expect(tierAllows('core','email')).toBe(false));
  it('accepts scoped contractor receipt', () => expect(responseReceiptSchema.safeParse(receipt).success).toBe(true));
  it('rejects insurance agency sender and policy fields', () => { expect(responseReceiptSchema.safeParse({ ...receipt, source_project_id: '0a711309-b70b-4e42-a482-f4913cc7c3a0' }).success).toBe(false); expect(responseReceiptSchema.safeParse({ ...receipt, payload: { ...receipt.payload, policy_number: 'private' } }).success).toBe(false); });
  it('rejects freeform chat/policy document payloads', () => expect(responseReceiptSchema.safeParse({ ...receipt, payload: { ...receipt.payload, body: 'private chat', document_url: 'https://example.com/policy' } }).success).toBe(false));
  it('requires appointment start/end', () => expect(responseReceiptSchema.safeParse({ ...receipt, type: 'appointment.status', payload: { ...receipt.payload, status: 'requested' } }).success).toBe(false));
  it('rejects marketing purpose', () => expect(workflowSchema.safeParse({ companyId: uuid, tier:'email', brand:'Roofing', template:'test', channels:['email'], purpose:'marketing' }).success).toBe(false));
  it('substitutes only property/provider fields', () => expect(responseDraft('Fixture Roofing','{provider}: {property}','Fixture Street')).toContain('Fixture Roofing: Fixture Street'));
  it('never permits direct contractor-to-agency envelope', () => expect(responseEnvelopeSchema.safeParse({ schema_version:2, target_project_id:'0a711309-b70b-4e42-a482-f4913cc7c3a0' }).success).toBe(false));
});