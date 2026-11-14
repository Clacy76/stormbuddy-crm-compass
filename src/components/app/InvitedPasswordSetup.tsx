import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { validateNewPassword } from "@/lib/auth-entry";

/** First-time invited users already have a verified session; existing users may skip this. */
export function InvitedPasswordSetup() {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [saved, setSaved] = useState(false);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      validateNewPassword(password, confirmation);
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setSaved(true);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The password could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  if (saved) return <p role="status" className="rounded-md bg-muted p-3 text-left text-sm">Password saved. Use your email and this password the next time you sign in.</p>;

  return (
    <form className="grid gap-3 rounded-md border border-border p-4 text-left" onSubmit={save}>
      <div>
        <h2 className="font-semibold">Create a password for next time</h2>
        <p className="mt-1 text-xs text-muted-foreground">For a new invited account, choose your own password now. If you already had one, you can skip this.</p>
      </div>
      <div>
        <Label htmlFor="invited-password">New password</Label>
        <div className="relative">
          <Input id="invited-password" type={show ? "text" : "password"} minLength={8} maxLength={72} autoComplete="new-password" className="pr-10" value={password} onChange={(event) => setPassword(event.target.value)} required />
          <Button type="button" variant="ghost" size="icon" aria-label={show ? "Hide password" : "Show password"} className="absolute right-0 top-0" onClick={() => setShow((value) => !value)}>{show ? <EyeOff /> : <Eye />}</Button>
        </div>
      </div>
      <div>
        <Label htmlFor="invited-password-confirm">Confirm password</Label>
        <Input id="invited-password-confirm" type={show ? "text" : "password"} minLength={8} maxLength={72} autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required />
      </div>
      {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
      <Button type="submit" disabled={busy}>{busy ? "Saving password…" : "Save password"}</Button>
    </form>
  );
}
