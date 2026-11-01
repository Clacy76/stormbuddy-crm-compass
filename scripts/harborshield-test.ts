// HarborShield 360 Phase 1 end-to-end test (Tests A, B, D). Run: bun scripts/harborshield-test.ts
// Needs SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SERVICE_ROLE_KEY. Creates and deletes its own fictional users.
import { createClient } from "@supabase/supabase-js";
const URL_ = process.env.SUPABASE_URL!, PUB = process.env.SUPABASE_PUBLISHABLE_KEY!, SR = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const admin = createClient(URL_, SR, { auth: { persistSession: false } });
const mk = () => createClient(URL_, PUB, { auth: { persistSession: false, autoRefreshToken: false } });
const results: [string, boolean, string][] = [];
const check = (n: string, ok: boolean, info = "") => results.push([n, ok, info]);
const pw = "Test-" + crypto.randomUUID();
const ids: string[] = []; const emails: Record<string, string> = {};
const c: Record<string, ReturnType<typeof mk>> = {};
let A = "", B = "";
async function main() {
  for (const n of ["owner", "home", "home2", "otherCo"]) {
    const email = `hs-test-${n.toLowerCase()}-${Date.now()}@example.com`; emails[n] = email;
    const { data, error } = await admin.auth.admin.createUser({ email, password: pw, email_confirm: true }); if (error) throw error;
    ids.push(data.user.id); c[n] = mk(); const s = await c[n].auth.signInWithPassword({ email, password: pw }); if (s.error) throw s.error;
  }
  A = (await c.owner.rpc("create_company", { _name: "Johnson Roofing (test)" })).data as string;
  B = (await c.otherCo.rpc("create_company", { _name: "Other Roofing (test)" })).data as string;
  const lead = "L-TEST1";
  await c.owner.from("crm_records").insert({ company_id: A, kind: "leads", rec_id: lead, data: { name: "John Johnson", address: "1 Test Ln", value: 25000 } });

  // Test A: link + roadmap
  const bad = await c.home.rpc("create_homeowner_invite", { _company: A, _lead: lead, _email: emails.home, _label: "x", _address: "x" });
  check("Homeowner cannot create invites", !!bad.error);
  const tok = (await c.owner.rpc("create_homeowner_invite", { _company: A, _lead: lead, _email: emails.home, _label: "John Johnson", _address: "1 Test Ln" })).data as string;
  check("Contractor creates invite", !!tok);
  const wrong = (await c.home2.rpc("accept_homeowner_invite", { _token: tok })).data as { ok: boolean };
  check("Different email cannot use invite", wrong?.ok === false);
  const ok = (await c.home.rpc("accept_homeowner_invite", { _token: tok })).data as { ok: boolean };
  check("Invited homeowner joins", ok?.ok === true);
  const link = (await c.home.from("homeowner_links").select("company_name,address").eq("homeowner_id", ids[1]!)).data ?? [];
  check("Homeowner sees their property + contractor name", link.length === 1 && link[0]!.company_name === "Johnson Roofing (test)");
  await c.owner.from("project_roadmaps").upsert({ company_id: A, lead_rec_id: lead, stages: [{ id: "inspection_scheduled", label: "", status: "current", visible: true }, { id: "qc", label: "", status: "upcoming", visible: false }], updates: [{ at: new Date().toISOString(), text: "Inspection Tuesday" }] });
  const rm = (await c.home.from("project_roadmaps").select("stages,updates").eq("company_id", A).eq("lead_rec_id", lead).maybeSingle()).data;
  check("Homeowner sees roadmap update", !!rm && JSON.stringify(rm.updates).includes("Inspection Tuesday"));
  const hw = await c.home.from("project_roadmaps").update({ updates: [] }).eq("company_id", A).eq("lead_rec_id", lead).select();
  check("Homeowner cannot edit roadmap", (hw.data ?? []).length === 0);
  check("Homeowner cannot read contractor lead record (price)", ((await c.home.from("crm_records").select("data").eq("company_id", A)).data ?? []).length === 0);
  check("Homeowner cannot read commissions/proposals", ((await c.home.from("commissions").select("id")).data ?? []).length === 0 && ((await c.home.from("proposals").select("id")).data ?? []).length === 0);

  // Test B: documents both ways
  const p1 = `${A}/leads/${lead}/shared.jpg`, p2 = `${A}/leads/${lead}/private.jpg`;
  const img = new Blob([new Uint8Array([255, 216, 255, 217])], { type: "image/jpeg" });
  await c.owner.storage.from("field-photos").upload(p1, img); await c.owner.storage.from("field-photos").upload(p2, img);
  await c.owner.from("shared_items").insert({ company_id: A, lead_rec_id: lead, path: p1, name: "Front slope", category: "Inspection" });
  const vis = (await c.home.from("shared_items").select("path").eq("company_id", A)).data ?? [];
  check("Homeowner sees only shared file", vis.length === 1 && vis[0]!.path === p1);
  check("Homeowner can download shared file", !(await c.home.storage.from("field-photos").download(p1)).error);
  check("Homeowner cannot download unshared file", !!(await c.home.storage.from("field-photos").download(p2)).error);
  const hp = `${A}/homeowner/${lead}/insurance.pdf`;
  const up = await c.home.storage.from("field-photos").upload(hp, new Blob(["%PDF-1.4"], { type: "application/pdf" }));
  check("Homeowner uploads a document", !up.error, up.error?.message ?? "");
  const ins = await c.home.from("shared_items").insert({ company_id: A, lead_rec_id: lead, kind: "document", path: hp, name: "insurance.pdf", category: "Insurance", from_homeowner: true, shared_by: ids[1] });
  check("Homeowner upload recorded", !ins.error, ins.error?.message ?? "");
  const fake = await c.home.from("shared_items").insert({ company_id: A, lead_rec_id: lead, path: p2, name: "x", from_homeowner: false });
  check("Homeowner cannot share contractor files", !!fake.error);
  const seen = (await c.owner.from("shared_items").select("name,from_homeowner,created_at").eq("lead_rec_id", lead).eq("from_homeowner", true)).data ?? [];
  check("Upload appears on contractor job with date", seen.length === 1 && !!seen[0]!.created_at);
  check("Contractor can open homeowner upload", !(await c.owner.storage.from("field-photos").download(hp)).error);

  // Test D: privacy
  check("Other homeowner sees nothing", ((await c.home2.from("shared_items").select("id")).data ?? []).length === 0 && ((await c.home2.from("project_roadmaps").select("lead_rec_id")).data ?? []).length === 0);
  check("Other homeowner cannot download shared file", !!(await c.home2.storage.from("field-photos").download(p1)).error);
  check("Other contractor sees nothing", ((await c.otherCo.from("shared_items").select("id").eq("company_id", A)).data ?? []).length === 0 && ((await c.otherCo.from("homeowner_links").select("id").eq("company_id", A)).data ?? []).length === 0);
  const up2 = await c.home2.storage.from("field-photos").upload(`${A}/homeowner/${lead}/evil.pdf`, new Blob(["x"]));
  check("Other homeowner cannot upload into this job", !!up2.error);
  const p3 = `${A}/leads/L-TEST1/later.jpg`;
  await c.owner.storage.from("field-photos").upload(p3, img);
  await c.owner.from("shared_items").insert({ company_id: A, lead_rec_id: lead, path: p3, name: "Later", category: "Inspection" });
  await c.owner.from("homeowner_links").update({ revoked_at: new Date().toISOString() }).eq("company_id", A).eq("lead_rec_id", lead);
  const r1 = ((await c.home.from("shared_items").select("id")).data ?? []).length; const r2 = await c.home.storage.from("field-photos").download(p3); check("Removed homeowner loses access", r1 === 0 && !!r2.error, `rows=${r1} dl=${r2.error ? "blocked" : "allowed"}`);
  const again = (await c.home.rpc("accept_homeowner_invite", { _token: tok })).data as { ok: boolean };
  check("Old invite cannot restore access", again?.ok === false);
}
main().catch((e) => check("script crashed", false, String(e))).finally(async () => {
  if (A) { await admin.storage.from("field-photos").remove([`${A}/leads/L-TEST1/shared.jpg`, `${A}/leads/L-TEST1/private.jpg`, `${A}/leads/L-TEST1/later.jpg`, `${A}/homeowner/L-TEST1/insurance.pdf`]); }
  for (const id of [A, B].filter(Boolean)) {
    for (const t of ["access_audit", "shared_items", "project_roadmaps", "homeowner_links", "crm_records", "company_members"]) await admin.from(t).delete().eq("company_id", id);
    await admin.from("companies").delete().eq("id", id);
  }
  for (const id of ids) await admin.auth.admin.deleteUser(id);
  for (const [n, ok, info] of results) console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? " — " + info : ""}`);
  console.log(`${results.filter((r) => r[1]).length}/${results.length} passed`);
});
