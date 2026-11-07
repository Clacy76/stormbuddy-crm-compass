import { useState } from "react";
import { toast } from "sonner";
import { Check } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useCompany } from "@/lib/company";
import { useStormyAvatar } from "@/components/app/StormyAvatarContext";
import { avatarById, STORMY_AVATARS, type StormyAvatarId } from "@/lib/stormy-avatars";

/** Settings > Appearance & Branding: choose Stormy's look. Same Stormy underneath. */
export function StormyAvatarPicker() {
  const { active } = useCompany();
  const { avatarId, userChoice, companyDefault, saveMine, saveDefault } = useStormyAvatar();
  const [pick, setPick] = useState<StormyAvatarId | null>(null);
  const selected = pick ?? avatarId;
  const isAdmin = active.role === "owner" || active.role === "office";
  const run = async (p: Promise<string | null>, ok: string) => { const e = await p; e ? toast.error(`Couldn't save: ${e}`) : toast.success(ok); };

  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <CardTitle>Appearance & Branding · Choose Your Stormy</CardTitle>
        <p className="text-xs text-muted-foreground">Only Stormy's picture changes. It's the same Stormy — same skills, memory, permissions and voice. The StormBuddy logo and Macy stay as they are.</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div role="radiogroup" aria-label="Stormy look" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {STORMY_AVATARS.map((a) => {
            const on = selected === a.id;
            return (
              <button key={a.id} type="button" role="radio" aria-checked={on} aria-label={`${a.name}${a.art ? "" : " (artwork coming soon)"}`} onClick={() => setPick(a.id)}
                className={`relative flex flex-col items-center gap-2 rounded-lg border-2 p-3 text-center transition focus:outline-none focus-visible:ring-2 focus-visible:ring-ring ${on ? "border-primary bg-primary/5" : "border-border hover:bg-muted"}`}>
                {on && <Check className="absolute right-2 top-2 h-4 w-4 text-primary" aria-hidden />}
                {a.art
                  ? <img src={a.art} alt="" className="h-20 w-20 object-contain" />
                  : <div aria-hidden className="grid h-20 w-20 place-items-center rounded-lg border border-dashed border-border px-1 text-[10px] text-muted-foreground">Artwork coming soon</div>}
                <span className="text-sm font-semibold text-ink">{a.name}</span>
                <span className="text-[11px] text-muted-foreground">{a.description}</span>
                {companyDefault === a.id && <Badge variant="secondary">Company default</Badge>}
              </button>
            );
          })}
        </div>
        {!avatarById(selected).art && <p className="text-xs text-muted-foreground">This look's approved artwork hasn't been added yet, so Stormy shows as Classic Cloud Stormy until it is.</p>}
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => run(saveMine(selected), "Your Stormy look is saved")}>Save my Stormy</Button>
          {userChoice && <Button variant="outline" onClick={() => { setPick(null); void run(saveMine(null), "Using the company default"); }}>Use company default</Button>}
          {isAdmin && <Button variant="secondary" onClick={() => run(saveDefault(selected), "Company default saved")}>Set as company default</Button>}
        </div>
        <p className="text-xs text-muted-foreground">{isAdmin ? "The company default applies to anyone who hasn't picked their own look." : "Your choice applies only to you. Your company owner can set the default."}</p>
      </CardContent>
    </Card>
  );
}
