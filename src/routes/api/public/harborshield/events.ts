import { createFileRoute } from '@tanstack/react-router';
import { callbackSchema, harborSignature, signaturesEqual, validPartnerTimestamp } from '@/lib/harborshield-contract';
export const Route = createFileRoute('/api/public/harborshield/events')({ server: { handlers: {
  POST: async ({ request }) => {
    const secret = process.env['HARBORSHIELD_WEBHOOK_SECRET'];
    if (process.env['HARBORSHIELD_CALLBACKS_VERIFIED'] !== 'true' || !secret || secret.length < 32) return Response.json({ error: 'Callback connection not enabled' }, { status: 503 });
    const timestamp = request.headers.get('x-renquest-timestamp') ?? ''; const signature = request.headers.get('x-renquest-signature') ?? '';
    if (request.headers.get('x-renquest-partner') !== 'harborshield' || !validPartnerTimestamp(timestamp, Date.now())) return Response.json({ error: 'Invalid sender' }, { status: 401 });
    const body = await request.text(); if (body.length > 65536) return Response.json({ error: 'Payload too large' }, { status: 413 });
    const url = new URL(request.url);
    if (!signaturesEqual(signature, await harborSignature(secret, timestamp, 'POST', `${url.pathname}${url.search}`, body))) return Response.json({ error: 'Invalid signature' }, { status: 401 });
    let event: ReturnType<typeof callbackSchema.parse>;
    try { event = callbackSchema.parse(JSON.parse(body)); } catch { return Response.json({ error: 'Invalid event' }, { status: 400 }); }
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const result = await supabaseAdmin.rpc('apply_harborshield_callback', { _event: event.event_id, _company: event.company_id, _binding: event.binding_id, _property: event.property_id, _external_customer: event.external_customer_id, _type: event.type, _version: event.version, _payload: event.payload });
    if (result.error) return Response.json({ error: 'Event rejected' }, { status: 409 });
    return Response.json({ event_id: event.event_id, receipt: result.data });
  },
} } });