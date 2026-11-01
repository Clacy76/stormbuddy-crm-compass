// Two-company, every-role security test. Run: bun scripts/security-test.ts (needs SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SERVICE_ROLE_KEY; dev server on :8080). Creates and deletes its own test users.
import { createClient } from "@supabase/supabase-js";
const URL_ = process.env.SUPABASE_URL!, PUB = process.env.SUPABASE_PUBLISHABLE_KEY!, SR = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const admin = createClient(URL_, SR, { auth: { persistSession: false } });
const mk = () => createClient(URL_, PUB, { auth: { persistSession: false, autoRefreshToken: false } });
const results: [string, boolean, string][] = [];
const check = (name: string, ok: boolean, info = "") => { results.push([name, ok, info]); };
const pw = "Test-" + crypto.randomUUID();
const users: Record<string, string> = {};
const clients: Record<string, ReturnType<typeof mk>> = {};
const tokens: Record<string, string> = {};
async function main() {
  for (const n of ["aOwner", "aRep", "aRep2", "aPm", "aMgr", "aCrew", "aOffice", "aAdmin", "bOwner"]) {
    const email = `sb-sectest-${n.toLowerCase()}-${Date.now()}@example.com`;
    const { data, error } = await admin.auth.admin.createUser({ email, password: pw, email_confirm: true, user_metadata: { full_name: n } });
    if (error) throw error;
    users[n] = data.user.id;
    const c = mk(); const s = await c.auth.signInWithPassword({ email, password: pw });
    if (s.error) throw s.error;
    clients[n] = c; tokens[n] = s.data.session!.access_token;
  }
  const A = (await clients.aOwner.rpc("create_company", { _name: "Test Co A" })).data as string;
  const B = (await clients.bOwner.rpc("create_company", { _name: "Test Co B" })).data as string;
  check("Owners can create companies", !!A && !!B);
  for (const [n, role] of [["aRep", "sales"], ["aRep2", "sales"], ["aPm", "pm"], ["aMgr", "sales_manager"], ["aCrew", "crew"], ["aOffice", "office"], ["aAdmin", "admin"]] as const) {
    const inv = await clients.aOwner.from("company_invites").insert({ company_id: A, role, created_by: users.aOwner }).select("code").single();
    const j = await clients[n].rpc("accept_invite", { _code: inv.data!.code });
    check(`${n} joins A by invite`, j.data === A, j.error?.message ?? "");
  }
  // Owner writes data
  await clients.aOwner.from("crm_state").upsert({ id: A, company_id: A, data: { leads: ["A secret lead"] } });
  await clients.aOwner.from("company_records").upsert([{ company_id: A, kind: "job_costs", data: [1] }, { company_id: A, kind: "schedule", data: [2] }, { company_id: A, kind: "books", data: { secret: 1 } }]);
  const com = await clients.aOwner.from("commissions").insert([{ company_id: A, rep_name: "Rep1", rep_user_id: users.aRep, data: { amount: 100 } }, { company_id: A, rep_name: "Rep2", rep_user_id: users.aRep2, data: { amount: 200 } }]).select("id");
  await clients.aOwner.from("proposals").insert({ company_id: A, address: "1 A St", customer: "x" });

  // Company isolation
  const b = clients.bOwner;
  check("B cannot read A's CRM", ((await b.from("crm_state").select("id").eq("company_id", A)).data ?? []).length === 0);
  check("B cannot read A's records", ((await b.from("company_records").select("kind").eq("company_id", A)).data ?? []).length === 0);
  check("B cannot read A's commissions", ((await b.from("commissions").select("id").eq("company_id", A)).data ?? []).length === 0);
  check("B cannot read A's proposals", ((await b.from("proposals").select("id").eq("company_id", A)).data ?? []).length === 0);
  check("B cannot list A's members", ((await b.from("company_members").select("user_id").eq("company_id", A)).data ?? []).length === 0);
  check("B cannot write A's CRM", !!(await b.from("crm_state").upsert({ id: A, company_id: A, data: {} })).error);
  const bu = await b.from("crm_state").update({ data: {} }).eq("company_id", A).select("id");
  check("B cannot overwrite A's CRM", (bu.data ?? []).length === 0);
  check("B cannot add itself to A", !!(await b.from("company_members").insert({ company_id: A, user_id: users.bOwner, role: "owner" } as never)).error);
  check("B cannot claim into A", !!(await b.rpc("claim_unclaimed", { _company: A })).error);
  check("B cannot create invites for A", !!(await b.from("company_invites").insert({ company_id: A, role: "owner", created_by: users.bOwner })).error);
  // Rep permissions
  const r = clients.aRep;
  const rc = (await r.from("commissions").select("rep_name")).data ?? [];
  check("Rep sees only own commissions", rc.length === 1 && rc[0].rep_name === "Rep1", JSON.stringify(rc));
  const kinds = ((await r.from("company_records").select("kind").eq("company_id", A)).data ?? []).map((x) => x.kind);
  check("Rep cannot read job costs or books", !kinds.includes("job_costs") && !kinds.includes("books"), kinds.join(","));
  check("Rep can read schedule", kinds.includes("schedule"));
  check("Rep cannot write schedule", ((await r.from("company_records").update({ data: [9] }).eq("company_id", A).eq("kind", "schedule").select("kind")).data ?? []).length === 0);
  check("Rep cannot write books", !!(await r.from("company_records").upsert({ company_id: A, kind: "books", data: {} })).error);
  check("Rep cannot change commission amounts", ((await r.from("commissions").update({ data: { amount: 9999 } }).eq("company_id", A).select("id")).data ?? []).length === 0);
  check("Rep cannot promote self", ((await r.from("company_members").update({ role: "owner" }).eq("user_id", users.aRep).select("role")).data ?? []).length === 0);
  check("Rep cannot create invites", !!(await r.from("company_invites").insert({ company_id: A, role: "owner", created_by: users.aRep })).error);
  const myId = com.data![0].id, otherId = com.data![1].id;
  check("Rep can flag own commission", !(await r.rpc("flag_commission", { _id: myId, _reason: "Wrong amount", _notes: "" })).error);
  check("Rep cannot flag another rep's commission", !!(await r.rpc("flag_commission", { _id: otherId, _reason: "x", _notes: "" })).error);
  // PM
  const pk = ((await clients.aPm.from("company_records").select("kind").eq("company_id", A)).data ?? []).map((x) => x.kind);
  check("PM reads job costs, not books", pk.includes("job_costs") && !pk.includes("books"), pk.join(","));
  check("PM cannot read commissions", ((await clients.aPm.from("commissions").select("id")).data ?? []).length === 0);
  // Anonymous
  const anon = mk();
  for (const t of ["crm_state", "proposals", "commissions", "company_records", "companies", "company_members", "buddy_conversation", "profiles"] as const) {
    const q = await anon.from(t).select("*").limit(1);
    check(`Signed-out visitor gets nothing from ${t}`, !!q.error || (q.data ?? []).length === 0, q.error?.message ?? `${q.data?.length} rows`);
  }
  // Stormy endpoint
  const base = "http://localhost:8080/api/chat";
  check("Stormy rejects no token", (await fetch(base)).status === 401);
  check("Stormy rejects other company's id", (await fetch(base, { headers: { Authorization: `Bearer ${tokens.bOwner}`, "X-Company-Id": A } })).status === 403);
  check("Stormy works for a member", (await fetch(base, { headers: { Authorization: `Bearer ${tokens.aRep}`, "X-Company-Id": A } })).status === 200);
  // Persistence after sign out / sign in in a fresh client
  await clients.aOwner.auth.signOut();
  const fresh = mk(); const { data: list } = await admin.auth.admin.getUserById(users.aOwner);
  await fresh.auth.signInWithPassword({ email: list.user!.email!, password: pw });
  const back = await fresh.from("crm_state").select("data").eq("id", A).maybeSingle();
  check("Records persist after sign-out / sign-in on a new client", JSON.stringify(back.data?.data).includes("A secret lead"));
  // ===== Role workspaces
  const o = clients.aOwner.auth ? null : null; void o;
  const own = fresh, rep = clients.aRep, rep2 = clients.aRep2;
  const ins = await own.from("crm_records").insert([
    { company_id: A, kind: "leads", rec_id: "L-owner", data: { id: "L-owner" }, assignees: [] },
    { company_id: A, kind: "jobs", rec_id: "J-1", data: { id: "J-1" }, assignees: [users.aPm, users.aCrew] },
    { company_id: A, kind: "jobs", rec_id: "J-2", data: { id: "J-2" }, assignees: [] },
  ]);
  check("Owner creates records", !ins.error, ins.error?.message);
  check("Rep creates own lead", !(await rep.from("crm_records").insert({ company_id: A, kind: "leads", rec_id: "L-rep1", data: { id: "L-rep1" } })).error);
  check("Rep2 creates own lead", !(await rep2.from("crm_records").insert({ company_id: A, kind: "leads", rec_id: "L-rep2", data: { id: "L-rep2" } })).error);
  const rl = ((await rep.from("crm_records").select("rec_id").eq("company_id", A).eq("kind", "leads")).data ?? []).map((x) => x.rec_id);
  check("Rep sees only own leads", rl.length === 1 && rl[0] === "L-rep1", rl.join(","));
  check("Rep cannot hand own lead to another rep", ((await rep.from("crm_records").update({ owner_id: users.aRep2 }).eq("rec_id", "L-rep1").select("rec_id")).data ?? []).length === 0);
  check("Rep cannot edit another rep's lead", ((await rep.from("crm_records").update({ data: { x: 1 } }).eq("rec_id", "L-rep2").select("rec_id")).data ?? []).length === 0);
  check("Rep can create a health report", !(await rep.from("crm_records").insert({ company_id: A, kind: "health_reports", rec_id: "HR-1", data: { id: "HR-1" } })).error);
  check("Rep can prepare a proposal", !(await rep.from("proposals").insert({ company_id: A, address: "9 Rep St", customer: "c" })).error);
  check("Rep cannot see owner's proposal", ((await rep.from("proposals").select("address").eq("company_id", A)).data ?? []).every((p) => p.address === "9 Rep St"));
  check("Rep sees no jobs they didn't sell", ((await rep.from("crm_records").select("rec_id").eq("company_id", A).eq("kind", "jobs")).data ?? []).length === 0);
  // team for sales manager containing rep1 only
  const team = await own.from("teams").insert({ company_id: A, name: "Team 1", manager_id: users.aMgr }).select("id").single();
  check("Owner creates team", !team.error, team.error?.message);
  check("Manager adds rep to own team", !(await clients.aMgr.from("team_members").insert({ team_id: team.data!.id, company_id: A, user_id: users.aRep })).error);
  const ml = ((await clients.aMgr.from("crm_records").select("rec_id").eq("company_id", A).eq("kind", "leads")).data ?? []).map((x) => x.rec_id);
  check("Sales manager sees team rep's lead, not other rep's", ml.includes("L-rep1") && !ml.includes("L-rep2") && !ml.includes("L-owner"), ml.join(","));
  check("Sales manager cannot read books or payroll", ((await clients.aMgr.from("company_records").select("kind").in("kind", ["books", "payroll"])).data ?? []).length === 0);
  const mc = ((await clients.aMgr.from("commissions").select("rep_name")).data ?? []).map((x) => x.rep_name);
  check("Sales manager sees team pay only", mc.length === 1 && mc[0] === "Rep1", mc.join(","));
  // PM and crew
  const pj = ((await clients.aPm.from("crm_records").select("rec_id").eq("kind", "jobs")).data ?? []).map((x) => x.rec_id);
  check("PM sees assigned job only", pj.length === 1 && pj[0] === "J-1", pj.join(","));
  check("PM can manage assigned job", ((await clients.aPm.from("crm_records").update({ data: { id: "J-1", stage: 2 } }).eq("rec_id", "J-1").select("rec_id")).data ?? []).length === 1);
  check("PM cannot edit unassigned job", ((await clients.aPm.from("crm_records").update({ data: {} }).eq("rec_id", "J-2").select("rec_id")).data ?? []).length === 0);
  const cj = ((await clients.aCrew.from("crm_records").select("rec_id, kind")).data ?? []);
  check("Crew sees only its assigned job", cj.length === 1 && cj[0].rec_id === "J-1", JSON.stringify(cj));
  check("Crew cannot read job costs or books", ((await clients.aCrew.from("company_records").select("kind").in("kind", ["job_costs", "books", "payroll"])).data ?? []).length === 0);
  // Office
  await own.from("company_records").upsert({ company_id: A, kind: "payroll", data: { secret: 1 } });
  const ok2 = ((await clients.aOffice.from("company_records").select("kind").eq("company_id", A)).data ?? []).map((x) => x.kind);
  check("Office reads books", ok2.includes("books"), ok2.join(","));
  check("Office cannot read payroll without permission", !ok2.includes("payroll"), ok2.join(","));
  check("Office cannot read commissions without permission", ((await clients.aOffice.from("commissions").select("id")).data ?? []).length === 0);
  check("Office cannot grant itself payroll", !!(await clients.aOffice.from("role_permissions").insert({ company_id: A, role: "office", area: "payroll", action: "view", scope: "company" })).error);
  check("Owner grants office payroll", !(await own.from("role_permissions").insert({ company_id: A, role: "office", area: "payroll", action: "view", scope: "company" })).error);
  check("Office reads payroll after owner grants it", ((await clients.aOffice.from("company_records").select("kind").eq("kind", "payroll")).data ?? []).length === 1);
  // Admin
  const ad = clients.aAdmin;
  check("Admin cannot see books/payroll", ((await ad.from("company_records").select("kind").in("kind", ["books", "payroll"])).data ?? []).length === 0);
  check("Admin cannot see commissions", ((await ad.from("commissions").select("id")).data ?? []).length === 0);
  check("Admin cannot see leads", ((await ad.from("crm_records").select("rec_id").eq("kind", "leads")).data ?? []).length === 0);
  check("Admin can invite a sales rep", !(await ad.from("company_invites").insert({ company_id: A, role: "sales", created_by: users.aAdmin })).error);
  check("Admin cannot create an owner invite", !!(await ad.from("company_invites").insert({ company_id: A, role: "owner", created_by: users.aAdmin })).error);
  check("Admin cannot make self owner", ((await ad.from("company_members").update({ role: "owner" }).eq("user_id", users.aAdmin).select("role")).data ?? []).length === 0);
  check("Admin cannot demote the owner", ((await ad.from("company_members").update({ role: "sales" }).eq("user_id", users.aOwner).select("role")).data ?? []).length === 0);
  // Cross-company on new tables
  check("B cannot read A's individual records", ((await b.from("crm_records").select("rec_id").eq("company_id", A)).data ?? []).length === 0);
  check("B cannot read A's teams or permissions", ((await b.from("teams").select("id").eq("company_id", A)).data ?? []).length === 0 && ((await b.from("role_permissions").select("role").eq("company_id", A)).data ?? []).length === 0);
  check("B cannot insert records into A", !!(await b.from("crm_records").insert({ company_id: A, kind: "leads", rec_id: "evil", data: {} })).error);
  // Audit
  const ra = ((await rep.from("commission_audit").select("commission_id")).data ?? []);
  check("Pay changes are audited; rep sees only own history", ra.length >= 1 && ra.every((x) => x.commission_id === myId), String(ra.length));
  check("Signed-out visitor gets nothing from new tables", ((await anon.from("crm_records").select("rec_id")).data ?? []).length === 0 && ((await anon.from("commission_audit").select("id")).data ?? []).length === 0);
  // Cleanup
  await admin.from("companies").delete().in("id", [A, B]);
  for (const id of Object.values(users)) await admin.auth.admin.deleteUser(id);
  let pass = 0; for (const [n, ok, i] of results) { console.log(ok ? "PASS" : "FAIL", n, ok ? "" : i); if (ok) pass++; }
  console.log(`${pass}/${results.length} passed`);
}
main().catch(async (e) => { console.error("ERROR", e); await admin.from("companies").delete().like("name", "Test Co %"); for (const id of Object.values(users)) await admin.auth.admin.deleteUser(id); });
