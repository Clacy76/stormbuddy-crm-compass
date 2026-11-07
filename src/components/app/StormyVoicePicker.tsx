import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { STORMY_LANGUAGES, STORMY_VOICES, VOICE_PREF_KEY, readVoicePref, type StormyLanguageId, type StormyVoiceId } from "@/lib/stormy-voice";

/** Lets each user pick Stormy's speaking voice and language. Saved on this device. */
export function StormyVoicePicker() {
  const [pref, setPref] = useState<{ voice: StormyVoiceId; language: StormyLanguageId }>({ voice: "marin", language: "en" });
  useEffect(() => setPref(readVoicePref()), []);
  function update(next: Partial<typeof pref>) {
    const v = { ...pref, ...next };
    setPref(v);
    localStorage.setItem(VOICE_PREF_KEY, JSON.stringify(v));
  }
  return (
    <Card>
      <CardHeader><CardTitle>Stormy's voice</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div>
          <Label>Voice</Label>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {STORMY_VOICES.map((v) => (
              <button key={v.id} type="button" aria-pressed={pref.voice === v.id} onClick={() => update({ voice: v.id })}
                className={`rounded-lg border p-2 text-left text-sm ${pref.voice === v.id ? "border-primary bg-primary/10" : "border-border"}`}>
                <span className="font-semibold">{v.label}</span><span className="block text-xs text-muted-foreground">{v.style}</span>
              </button>
            ))}
          </div>
        </div>
        <div>
          <Label htmlFor="stormy-lang">Language</Label>
          <select id="stormy-lang" value={pref.language} onChange={(e) => update({ language: e.target.value as StormyLanguageId })}
            className="mt-2 w-full rounded-md border border-input bg-background p-2 text-sm">
            {STORMY_LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
          </select>
        </div>
        <p className="text-xs text-muted-foreground">Takes effect the next time you start talking with Stormy. Saved for you on this device.</p>
      </CardContent>
    </Card>
  );
}
