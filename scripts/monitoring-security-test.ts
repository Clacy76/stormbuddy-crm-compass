// Isolated synthetic tenant/user checks. Never prints credentials or tokens.
import { createClient } from '@supabase/supabase-js';
import { writeFileSync, readFileSync } from 'node:fs';
const url = process.env['SUPABASE_URL']; const pub = process.env['SUPABASE_PUBLISHABLE_KEY']; const secret = process.env['SUPABASE_SERVICE_ROLE_KEY'];
if (!url || !pub || !secret) throw new Error('Test credentials unavailable');
const client = (key: string) => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: (input, init) => { const h = new Headers(init?.headers); if (key.startsWith('sb_') && h.get('Authorization') === `Bearer ${key}`) h.delete('Authorization'); h.set('apikey', key); return fetch(input, { ...init, headers: h }); } } });
const admin = client(secret);
const statePath = '/tmp/browser/harbor-monitoring/fixture.json';
if (process.argv.includes('--cleanup')) {
  const state = JSON.parse(readFileSync(statePath, 'utf8'));
  for (const table of ['harborshield_inbox','harborshield_outbox','harborshield_bindings','property_storm_events', 'property_monitoring_consents', 'monitored_properties', 'room_messages', 'room_members', 'project_rooms', 'shared_items', 'project_roadmaps', 'homeowner_links', 'access_audit', 'crm_records']) {
    const r = await admin.from(table).delete().eq(table === 'companies' ? 'id' : 'company_id', state.companyId); if (r.error) throw new Error(`Cleanup ${table}: ${r.error.code}`);
  }
  for (const id of state.users) { const result = await admin.auth.admin.deleteUser(id); if (result.error) throw new Error('Synthetic user cleanup failed'); }
  console.log('Synthetic property, consent, events and users cleaned; empty synthetic tenant retained by last-owner constraint');
} else {
  const users: string[] = []; const clients = []; const emails = [];
  for (const label of ['owner', 'home', 'other']) {
    const email = `monitoring-${label}-${crypto.randomUUID()}@example.com`; const password = crypto.randomUUID();
    const u = await admin.auth.admin.createUser({ email, password, email_confirm: true }); if (!u.data.user || u.error) throw new Error('Fixture signup failed'); users.push(u.data.user.id); emails.push(email);
    const c = client(pub); if ((await c.auth.signInWithPassword({ email, password })).error) throw new Error('Fixture signin failed'); clients.push(c);
  }
  const [owner, home, other] = clients; if (!owner || !home || !other) throw new Error('Missing fixture clients');
  const companyId = (await owner.rpc('create_company', { _name: 'Monitoring isolated test' })).data;
  if (!companyId) throw new Error('Company fixture failed');
  writeFileSync(statePath, JSON.stringify({ companyId, users }));
  const assert = (ok: boolean, name: string) => { if (!ok) throw new Error(`FAIL ${name}`); console.log(`PASS ${name}`); };
  await owner.from('crm_records').insert({ company_id: companyId, kind: 'leads', rec_id: 'MONITOR-TEST', data: { name: 'Synthetic monitoring property', address: '1 Synthetic Test Lane', lat: 35.5, lng: -97.5 } });
  const token = (await owner.rpc('create_homeowner_invite', { _company: companyId, _lead: 'MONITOR-TEST', _email: emails[1], _label: 'Synthetic homeowner', _address: 'Ignored caller address' })).data;
  assert(typeof token === 'string', 'real invitation created');
  const property = (await owner.from('monitored_properties').select('*').eq('company_id', companyId).single()).data;
  if (!property) throw new Error('No property');
  assert(property.address === '1 Synthetic Test Lane', 'property address taken from authorized CRM record');
  assert((await other.rpc('accept_homeowner_invite', { _token: token })).data?.ok === false, 'wrong verified email rejected');
  assert((await home.rpc('accept_homeowner_invite', { _token: token })).data?.ok === true, 'verified homeowner acceptance');
  assert((await owner.rpc('set_property_monitoring_consent', { _property: property.id, _monitoring: true, _email: true, _sms: true, _call: true })).error !== null, 'contractor cannot grant homeowner consent');
  assert((await other.from('monitored_properties').select('id').eq('id', property.id)).data?.length === 0, 'unrelated account cannot read property');
  assert((await home.rpc('sync_property_storm_events', { _property: property.id })).error !== null, 'no consent prevents storm sync');
  assert((await home.rpc('set_property_monitoring_consent', { _property: property.id, _monitoring: true, _email: false, _sms: true, _call: false })).error === null, 'homeowner grants separate channel permissions');
  const c = (await home.from('property_monitoring_consents').select('*').eq('property_id', property.id).single()).data;
  assert(c?.monitoring === true && c?.sms === true && c?.email === false && c?.call === false, 'channel values persisted exactly');
  assert((await home.rpc('confirm_monitoring_location', { _property: property.id, _lat: 35.5, _lng: -97.5 })).error === null, 'homeowner location confirmation');
  const sync1 = await home.rpc('sync_property_storm_events', { _property: property.id }); const sync2 = await home.rpc('sync_property_storm_events', { _property: property.id });
  assert(!sync1.error && sync2.data === 0, 'stored NOAA checks run and repeated sync does not duplicate');
  const audit = await owner.from('access_audit').select('action').eq('company_id', companyId);
  assert(audit.data?.some(a => a.action === 'monitoring_consent_changed') === true, 'consent audit persisted');
  const localLink = (await owner.from('homeowner_links').select('id,email').eq('company_id',companyId).single()).data;
  if (!localLink) throw new Error('No invitation fixture');
  const binding = await owner.rpc('prepare_harborshield_binding',{_property:property.id,_link:localLink.id});
  assert(Boolean(binding.data) && !binding.error,'tenant-scoped HarborShield binding prepared');
  assert((await other.rpc('prepare_harborshield_binding',{_property:property.id,_link:localLink.id})).error !== null,'unrelated user cannot bind property');
  const queueArgs={_binding:binding.data,_key:'fixture-v1',_type:'project.snapshot',_payload:{title:'Synthetic only'}};
  const first=await owner.rpc('queue_harborshield_event',queueArgs); const again=await owner.rpc('queue_harborshield_event',queueArgs);
  assert(Boolean(first.data) && first.data===again.data,'duplicate queue keys return one durable event');
  const row=(await admin.from('harborshield_bindings').select('*').eq('id',binding.data).single()).data;
  const callback={_event:crypto.randomUUID(),_company:companyId,_binding:binding.data,_property:property.id,_external_customer:row?.external_customer_id,_type:'enrollment.accepted',_version:1,_payload:{verified_email:localLink.email,remote_homeowner_id:crypto.randomUUID(),remote_property_id:crypto.randomUUID(),remote_enrollment_id:crypto.randomUUID()}};
  assert((await owner.rpc('apply_harborshield_callback',callback)).error !== null,'browser caller cannot forge acceptance callback');
  const applied=await admin.rpc('apply_harborshield_callback',callback); const repeat=await admin.rpc('apply_harborshield_callback',callback);
  assert(applied.data?.applied===true && repeat.data?.duplicate===true,'verified service callback is atomic and replay-idempotent');
  assert((await admin.rpc('apply_harborshield_callback',{...callback,_event:crypto.randomUUID(),_company:crypto.randomUUID()})).error !== null,'cross-tenant callback rejected');
  const gate=await owner.rpc('harborshield_outreach_eligibility',{_binding:binding.data,_channel:'sms'});
  assert(gate.data?.delivery_allowed===false && gate.data?.subscribed===false,'no add-on or delivery enabled by enrollment');
  const ownerSession=(await owner.auth.getSession()).data.session;
  const session = (await home.auth.getSession()).data.session;
  writeFileSync(statePath, JSON.stringify({ companyId, propertyId: property.id, users, session, ownerSession, storageKey: `sb-${new URL(url).hostname.split('.')[0]}-auth-token` }));
  console.log('Ready for homeowner UI validation; fixtures pending cleanup');
}