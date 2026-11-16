import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Star, GraduationCap, Landmark, Radar, Ruler } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { vendors } from "@/lib/demo-data";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { platformPerks } from "@/lib/platform-perks";
import { useCompany } from "@/lib/company";
import { measurementMarketplaceRoute } from "@/lib/measure-entry";

export const Route = createFileRoute("/_authenticated/dashboard/marketplace")({
  head: () => ({ meta: [
    { title: "Marketplace — StormBuddy" },
    { name: "description", content: "Open your company's vendor, lead-generation, Trade Connect and measurement destinations." },
    { property: "og:title", content: "Marketplace — StormBuddy" },
    { property: "og:description", content: "Open your company's vendor, lead-generation, Trade Connect and measurement destinations." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Market,
});

function Market() {
  const { active } = useCompany();
  if (!active.isSandbox) return <div className="space-y-4"><div><h2 className="text-2xl font-bold">Your business, connected.</h2><p className="mt-2 text-muted-foreground">Open the live vendor, lead-generation and measurement workflows available to your company.</p></div><div className="grid gap-4 sm:grid-cols-2">
    {([["My Vendors", "Your saved company vendor directory.", "/dashboard/vendors"], ["Trade Connect", "Find fence and gutter professionals.", "/dashboard/trade-connect"], ["Lead Generation", "Provider discovery and saved company requests.", "/dashboard/lead-generation"], ["Roof measurements", "Open the CRM measurement workflow.", measurementMarketplaceRoute(active.isSandbox)]] as const).map(([title, detail, to]) => <Card key={title}><CardContent className="p-5"><h3 className="font-bold">{title}</h3><p className="mt-2 text-sm text-muted-foreground">{detail}</p><Button asChild variant="outline" className="mt-4"><Link to={to}>{title}</Link></Button></CardContent></Card>)}
  </div><p className="rounded-lg border border-border bg-muted/30 p-3 text-sm text-muted-foreground">Lender applications, marketplace quote delivery, training enrollment, and external BuddyScope ordering are not connected here. No application or request is created on this page.</p></div>;
  return <SandboxMarket />;
}

function SandboxMarket() {
  const [v, setV] = useState<(typeof vendors)[number] | null>(null);
  const [request, setRequest] = useState<string | null>(null);
  const [recorded, setRecorded] = useState<string[]>([]);
  const [details, setDetails] = useState("");
  const [borrower, setBorrower] = useState("Homeowner");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-2xl font-bold">Your business, connected.</h2><p className="mt-2 text-muted-foreground">Vendors, lenders, leads and measurements. All in StormBuddy.</p></div><Button asChild variant="outline"><Link to="/dashboard/trade-connect">Find fence & gutter pros in Trade Connect</Link></Button></div>
      <Badge variant="demo">Demo marketplace · no applications, leads or measurements are sent</Badge>
      <Tabs defaultValue="vendors">
        <TabsList className="flex h-auto w-fit max-w-full flex-wrap"><TabsTrigger value="vendors">Vendors</TabsTrigger><TabsTrigger value="lenders">Lenders & financing</TabsTrigger><TabsTrigger value="leads">Lead generation</TabsTrigger><TabsTrigger value="measurements">BuddyScope</TabsTrigger><TabsTrigger value="academy">Storm Buddy University — SBU</TabsTrigger></TabsList>
        <TabsContent value="vendors">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {vendors.map((x) => (
          <Card key={x.name} className="transition-all hover:-translate-y-1 hover:shadow-elevated">
            <CardContent className="p-5">
              <div className="flex items-center justify-between"><Badge variant="info">{x.cat}</Badge><span className="flex items-center gap-1 text-sm"><Star className="h-4 w-4 fill-warning text-warning" />{x.rating}</span></div>
              <h3 className="mt-3 text-lg font-bold text-ink">{x.name}</h3>
              <p className="text-sm text-muted-foreground">{x.jobs} jobs completed · {x.tag}</p>
              <p className="mt-3 font-semibold">{x.price}</p>
              <Button variant="hero" className="mt-4 w-full" onClick={() => setV(x)}>Request quote</Button>
            </CardContent>
          </Card>
        ))}
      </div>
        </TabsContent>
        <TabsContent value="lenders"><section className="grid gap-6 py-6 md:grid-cols-[1fr_320px]"><div><Landmark className="h-9 w-9 text-ink-primary" /><div className="mt-5 flex flex-wrap gap-2">{["Homeowner","Roofing business"].map(item=><Button key={item} variant={borrower===item?"default":"outline"} aria-pressed={borrower===item} onClick={()=>setBorrower(item)}>{item}</Button>)}</div><h3 className="mt-4 text-2xl font-bold">{borrower==="Homeowner"?"Financing for your clients":"Funding for your roofing business"}</h3><p className="mt-3 max-w-2xl text-muted-foreground">{borrower==="Homeowner"?"Explore homeowner financing for roof replacement and repairs, with lender options alongside the job.":"Explore lines of credit, working-capital loans and revenue advances for your roofing company."}</p><p className="mt-4 text-sm text-muted-foreground">Subject to lender approval and terms. No lender is connected in this prototype; no rates or approval guarantees are offered.</p></div><Card><CardContent className="p-5"><Badge variant="demo">Illustrative lender inquiry</Badge><h3 className="mt-4 text-lg font-bold">{borrower==="Homeowner"?"Roof project financing":"Business funding"}</h3><p className="mt-2 text-sm text-muted-foreground">Prepare an inquiry. No credit application is submitted.</p><Button className="mt-5 w-full" onClick={()=>setRequest(`${borrower} financing inquiry`)}>Prepare inquiry</Button></CardContent></Card></section></TabsContent>
        <TabsContent value="leads"><section className="py-6"><Radar className="h-9 w-9 text-ink-primary" /><h3 className="mt-4 text-2xl font-bold">Lead generation through StormBuddy</h3><p className="mt-3 max-w-2xl text-muted-foreground">Provider discovery, saved partners and your company’s quote requests.</p><Button className="mt-5" asChild><Link to="/dashboard/lead-generation">Open Lead Generation</Link></Button><Button className="ml-2 mt-5" variant="outline" onClick={()=>setRequest("Lead generation inquiry")}>Prepare inquiry</Button><p className="mt-4 text-xs text-muted-foreground">Shared provider connection pending. Demo inquiries do not contact providers.</p></section></TabsContent>
        <TabsContent value="measurements"><section className="py-6"><Ruler className="h-9 w-9 text-ink-primary" /><p className="mt-4 text-sm font-semibold text-ink-primary">Free & unlimited</p><h3 className="mt-1 text-2xl font-bold">{platformPerks.buddyScope.name} roof measurements</h3><p className="mt-3 max-w-2xl text-muted-foreground">Your StormBuddy account unlocks free unlimited measurements through the CRM portal. Get one measurement free through StormBuddy at <a href={platformPerks.buddyScope.freeMeasurementUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-ink-primary hover:underline">{platformPerks.buddyScope.freeMeasurementLabel}</a>, or order and pay for standalone measurements at <a href={platformPerks.buddyScope.paidMeasurementUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-ink-primary hover:underline">{platformPerks.buddyScope.paidMeasurementLabel}</a>.</p><Button className="mt-5" onClick={()=>setRequest("BuddyScope measurement request")}>Prepare measurement request</Button><p className="mt-4 text-xs text-muted-foreground">BuddyScope is not connected in this prototype. No measurement report is produced.</p></section></TabsContent>
        <TabsContent value="academy"><section className="py-6"><GraduationCap className="h-9 w-9 text-ink-primary" /><h3 className="mt-4 text-2xl font-bold">{platformPerks.academy.name}</h3><p className="mt-3 max-w-2xl text-muted-foreground">Scale your business, train your salespeople and develop your team with StormBuddy curriculum.</p><div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[{title:"Roof foundations",text:"Roof components, types, pitch, shingles and performance."},{title:"Damage & inspections",text:"Hail and wind damage, roof inspections and drone use."},{title:"Claims & loss reports",text:"Insurance claims, documentation and loss reporting."},{title:"Sales & customer care",text:"Customer service, warranties and explaining the roofing process."},{title:"Prospecting & business",text:"Starting a roofing company, retail leads, marketing and commercial prospecting."},{title:"Commercial roofing",text:"TPO, flat and low-slope roofing systems."}].map(topic=><Card key={topic.title}><CardContent className="p-5"><h4 className="font-bold">{topic.title}</h4><p className="mt-2 text-sm text-muted-foreground">{topic.text}</p></CardContent></Card>)}</div><Button className="mt-6" onClick={()=>setRequest("Storm Buddy University — SBU training inquiry")}>Discuss team training</Button><p className="mt-4 text-xs text-muted-foreground">Curriculum overview from the University overview. Courses and enrollment are not connected in this preview.</p></section></TabsContent>
      </Tabs>
      {recorded.length>0 && <section className="border-t border-border pt-4"><h3 className="font-semibold">Session inquiry drafts</h3><ul className="mt-3 space-y-2">{recorded.map((item,i)=><li key={i} role="status" className="text-sm text-muted-foreground">{item} · recorded in this demo only, not sent</li>)}</ul></section>}
      <Dialog open={!!request} onOpenChange={o=>{if(!o){setRequest(null);setDetails("");}}}><DialogContent><DialogHeader><DialogTitle>{request}</DialogTitle></DialogHeader><form onSubmit={e=>{e.preventDefault();if(!request)return;setRecorded(items=>[...items,`${request}: ${details.trim()}`]);setRequest(null);setDetails("");}}><Label htmlFor="market-inquiry">Project or service-area details</Label><Textarea id="market-inquiry" className="mt-2" rows={4} required value={details} onChange={e=>setDetails(e.target.value)} placeholder="Client project, address or target service area…" /><p className="my-4 text-xs text-muted-foreground">Draft for this session only. No provider is contacted.</p><DialogFooter><Button type="submit">Save demo inquiry</Button></DialogFooter></form></DialogContent></Dialog>
      <Dialog open={!!v} onOpenChange={(o) => !o && setV(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Request quote · {v?.name}</DialogTitle></DialogHeader>
          <div><Label htmlFor="d">Job details</Label><Textarea id="d" rows={4} placeholder="Address, scope, timing…" /></div>
          <DialogFooter><Button variant="hero" onClick={() => { toast.success("Quote request saved for this session", { description: "No vendor was contacted." }); setV(null); }}>Send request</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
