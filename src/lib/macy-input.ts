/** The exact claim payload and message parts the Macy engine receives. Kept pure so tests can prove what is and is not sent. */
export interface MacyExtra { city: string; county: string; state: string; workScope: string; priceSheet: string; measurements: string }
export interface MacyPhoto { name: string; dataUrl: string }

export function macyRunContent(sup: { address?: unknown; carrier?: unknown; claim_number?: unknown; loss_date?: unknown; notes?: unknown; carrier_estimate_text?: unknown }, extra: MacyExtra, photos: MacyPhoto[]): unknown[] {
  const claim = { address: sup.address, city: extra.city, county: extra.county, state: extra.state, carrier: sup.carrier, claimNumber: sup.claim_number,
    dateOfLoss: sup.loss_date, workScope: extra.workScope, notes: sup.notes, measurementsFromStormBuddy: extra.measurements, carrierEstimate: sup.carrier_estimate_text, priceSheet: extra.priceSheet };
  const content: unknown[] = [{ type: "text", text: `Claim details:\n${JSON.stringify(claim, null, 2)}\n\n${photos.length} photos follow, numbered in order.` }];
  photos.forEach((p, i) => { content.push({ type: "text", text: `Photo ${i + 1}: ${p.name}` }); content.push({ type: "image", image: p.dataUrl }); });
  return content;
}
