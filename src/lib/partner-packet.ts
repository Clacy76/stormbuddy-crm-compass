// Builds a partner onboarding packet PDF in the browser at code-reveal time.
// The raw code is passed in memory only — never stored, logged or sent anywhere.
export const PARTNER_NAMES: Record<string, string> = { QXO: "QXO", ABC: "ABC Supply", SRS: "SRS Distribution" };
export const SANDBOX_URL = "https://newlook.stormbuddy.co/sandbox/redeem";

export async function downloadPartnerPacket(partner: string, code: string) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const name = PARTNER_NAMES[partner] ?? partner;
  const W = 612, M = 54;
  const navy: [number, number, number] = [23, 44, 71], orange: [number, number, number] = [255, 120, 61];
  const header = (title: string, n: number) => {
    doc.setFillColor(...navy); doc.rect(0, 0, W, 70, "F");
    doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(18); doc.text(title, M, 44);
    doc.setFontSize(9); doc.setFont("helvetica", "normal"); doc.text(`StormBuddy CRM · ${name} Partner Training · Page ${n} of 3`, M, 60);
    doc.setTextColor(20, 20, 20);
  };
  let y = 0;
  const para = (t: string, size = 11, bold = false) => { doc.setFont("helvetica", bold ? "bold" : "normal"); doc.setFontSize(size); const l = doc.splitTextToSize(t, W - 2 * M); doc.text(l, M, y); y += l.length * size * 1.35 + 6; };
  const list = (items: string[]) => items.forEach((t, i) => para(`${i + 1}. ${t}`));

  header(`Welcome, ${name} team`, 1); y = 110;
  para("This packet gives your team access to the StormBuddy CRM partner training sandbox — a private practice workspace with fictional roofing data.");
  para("Your organization's access code", 13, true);
  doc.setFillColor(240, 244, 249); doc.setDrawColor(...orange); doc.roundedRect(M, y, W - 2 * M, 54, 6, 6, "FD");
  doc.setFont("courier", "bold"); doc.setFontSize(18); doc.text(code, W / 2, y + 34, { align: "center" }); y += 76;
  para("Sandbox address", 13, true); para(SANDBOX_URL);
  para("Keep this code inside your organization. It can be used by each of your reps, each with their own login and their own private workspace. StormBuddy can rotate or turn it off at any time.", 10);
  para("Nothing in the sandbox is real: no charges, emails, texts, phone calls or supplier orders happen, and you never see real customer data.", 10);

  doc.addPage(); header("Set up your login (5 minutes)", 2); y = 110;
  list([
    `Open ${SANDBOX_URL} on a computer or phone.`,
    "Enter your supplier training code and a work email that does not already belong to a roofing company.",
    "Select “Email me a sandbox setup link”, then open the expiring one-time link in that inbox. Existing users can choose password sign-in instead.",
    "After verification, your code is checked again. You can create your own password before opening the workspace.",
    `You land in your own “${name} Training” workspace. The orange Partner Demo banner at the top confirms you are in the sandbox.`,
    "The guided tour opens on your first visit. You can reopen it anytime with “Guided tour” in the banner.",
  ]);
  para("Trouble signing in?", 13, true);
  list([
    "“Use a separate new login” — that email already belongs to a real company. Sign out and create a new login.",
    "“Invalid, disabled or already used” — check the code for typos (letters, numbers and dashes). If correct, contact your StormBuddy partner manager.",
    "“Too many attempts” — wait 15 minutes, then try again.",
    "“Workspace limit reached” — ask StormBuddy to raise your organization's limit.",
  ]);

  doc.addPage(); header("What to practice", 3); y = 110;
  list([
    "Dashboard: review the day's pipeline, KPIs and storm activity.",
    "Leads: open sample leads, add notes, and create a new lead.",
    "Storm Center: view sample hail and radar activity and canvass an area.",
    "Measurements (BuddyScope): open a lead's Measurements panel and review the sample roof report.",
    "Stormy: ask “find the lead at …”, “create a lead”, or “open my pipeline” (limited daily messages).",
    "AI Phone Demo: run Inbound Receptionist and Jackie Outbound scenarios — these are browser simulations, no real call is placed.",
    "Appointments: check the calendar for appointments created by the phone demo.",
    "First on the Door: see consent checks, opt-outs and blocked-call examples.",
    "Supplier order: build a simulated material order — nothing is sent to any supplier.",
    "Reset: use “Reset demo” in the banner to start over. It only affects your own workspace.",
  ]);
  para("Questions or feedback? Use “Feedback” in the demo banner — it goes straight to the StormBuddy team.", 10);
  doc.save(`StormBuddy_${partner}_Partner_Onboarding.pdf`);
}
