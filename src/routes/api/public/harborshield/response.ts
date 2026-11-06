import { createFileRoute } from '@tanstack/react-router';
import { harborSignature, signaturesEqual, validPartnerTimestamp } from '@/lib/harborshield-contract';
import { responseReceiptSchema } from '@/lib/storm-response';
export const Route = createFileRoute('/api/public/harborshield/response')({ server: { handlers: {
  POST: async ({ request }) => {
    const secret = process.env['HARBORSHIELD_WEBHOOK_SECRET'];
    if (process.env['HARBORSHIELD_CALLBACKS_VERIFIED'] !== 'true' || !secret || secret.length < 32) return Response.json({ error: 'Response connection not enabled' }, { status: 503 });
    const timestamp = request.headers.get('x-renquest-timestamp') ?? '';
    const signature = request.headers.get('x-renquest-signature') ?? '';
    if (request.headers.get('x-renquest-partner') !== 'harborshield' || !validPartnerTimestamp(timestamp, Date.now())) return Response.json({ error: 'Invalid sender' }, { status: 401 });
    const body = await request.text();
    if (new TextEncoder().encode(body).length > 16384) return Response.json({ error: 'Payload too large' }, { status: 413 });
    const url = new URL(request.url);
    if (!signaturesEqual(signature, await harborSignature(secret, timestamp, 'POST', `${url.pathname}${url.search}`, body))) return Response.json({ error: 'Invalid signature' }, { status: 401 });
    let event: ReturnType<typeof responseReceiptSchema.parse>;
    try { event = responseReceiptSchema.parse(JSON.parse(body)); } catch { return Response.json({ error: 'Invalid scoped receipt' }, { status: 400 }); }
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const result = await supabaseAdmin.rpc('apply_storm_response_receipt', { _event: event.event_id, _company: event.company_id, _property: event.property_id, _binding: event.binding_id, _response: event.response_id, _customer: event.external_customer_id, _type: event.type, _version: event.version, _payload: event.payload });
    if (result.error) return Response.json({ error: 'Receipt rejected' }, { status: 409 });
    return Response.json({ event_id: event.event_id, receipt: result.data }, { headers: { 'Cache-Control': 'no-store' } });
  },
} } });