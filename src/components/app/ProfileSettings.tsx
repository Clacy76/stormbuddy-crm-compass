import { useEffect, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Building2, CheckCircle2, ImagePlus, Loader2, Trash2, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCompany } from "@/lib/company";
import { supabase } from "@/integrations/supabase/client";
import { invoiceLogoFileError } from "@/lib/invoice-branding";
import {
  companyProfileSchema,
  emptyCompanyProfile,
  emptyMyProfile,
  firstValidationMessage,
  myProfileSchema,
  type CompanyProfileForm,
  type MyProfileForm,
} from "@/lib/profile-settings";
import { getWorkspaceProfileSettings, removeCompanyLogo, saveCompanyProfile, saveMyProfile, uploadCompanyLogo } from "@/lib/profile-settings.functions";

function Field({ id, label, value, disabled, onChange, type = "text", autoComplete, maxLength }: {
  id: string;
  label: string;
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  type?: string;
  autoComplete?: string;
  maxLength?: number;
}) {
  return <div className="space-y-1.5"><Label htmlFor={id}>{label}</Label><Input id={id} type={type} value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)} autoComplete={autoComplete} maxLength={maxLength} /></div>;
}

function Feedback({ error, success, warning }: { error: string; success: string; warning?: string }) {
  return <>
    {error && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
    {success && <p role="status" className="flex items-center gap-2 rounded-md border border-border bg-muted/40 p-3 text-sm"><CheckCircle2 className="h-4 w-4 text-primary" />{success}</p>}
    {warning && <p role="status" className="rounded-md border border-warning/30 bg-warning/10 p-3 text-sm text-warning-ink">{warning}</p>}
  </>;
}

export function ProfileSettings() {
  const { active, refresh } = useCompany();
  const queryClient = useQueryClient();
  const load = useServerFn(getWorkspaceProfileSettings);
  const saveCompany = useServerFn(saveCompanyProfile);
  const savePersonal = useServerFn(saveMyProfile);
  const uploadLogo = useServerFn(uploadCompanyLogo);
  const deleteLogo = useServerFn(removeCompanyLogo);
  const settingsQuery = useQuery({
    queryKey: ["workspace-profile-settings", active.companyId],
    queryFn: () => load({ data: { companyId: active.companyId } }),
    retry: false,
    refetchOnWindowFocus: false,
  });
  const data = settingsQuery.data;
  const [company, setCompany] = useState<CompanyProfileForm>(emptyCompanyProfile);
  const [profile, setProfile] = useState<MyProfileForm>(emptyMyProfile);
  const [companyBusy, setCompanyBusy] = useState(false);
  const [profileBusy, setProfileBusy] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const [companyError, setCompanyError] = useState("");
  const [profileError, setProfileError] = useState("");
  const [companySuccess, setCompanySuccess] = useState("");
  const [profileSuccess, setProfileSuccess] = useState("");
  const [logoWarning, setLogoWarning] = useState("");
  const [savedLogoUrl, setSavedLogoUrl] = useState("");
  const [selectedLogo, setSelectedLogo] = useState<File | null>(null);
  const [selectedLogoUrl, setSelectedLogoUrl] = useState("");

  useEffect(() => {
    if (!data) return;
    setCompany(data.company);
    setProfile(data.profile);
    setLogoWarning(data.logoWarning ?? "");
    setSelectedLogo(null);
  }, [data]);
  useEffect(() => {
    if (!selectedLogo) { setSelectedLogoUrl(""); return; }
    const url = URL.createObjectURL(selectedLogo);
    setSelectedLogoUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedLogo]);
  useEffect(() => {
    let alive = true;
    setSavedLogoUrl("");
    if (!data?.logoPath) return;
    void supabase.storage.from("company-branding").createSignedUrl(data.logoPath, 3600).then(({ data: signed, error }) => {
      if (!alive) return;
      if (error) { setLogoWarning("The saved logo could not be previewed. Reopen Settings to retry."); return; }
      setSavedLogoUrl(signed.signedUrl);
    });
    return () => { alive = false; };
  }, [data?.logoPath]);

  const updateCompany = <K extends keyof CompanyProfileForm>(key: K, value: CompanyProfileForm[K]) => {
    setCompany((current) => ({ ...current, [key]: value }));
    setCompanyError(""); setCompanySuccess("");
  };
  const updateProfile = <K extends keyof MyProfileForm>(key: K, value: MyProfileForm[K]) => {
    setProfile((current) => ({ ...current, [key]: value }));
    setProfileError(""); setProfileSuccess("");
  };
  const refreshSettings = async () => {
    await queryClient.invalidateQueries({ queryKey: ["workspace-profile-settings", active.companyId] });
    await queryClient.invalidateQueries({ queryKey: ["company-branding", active.companyId] });
    await refresh();
  };

  const submitCompany = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = companyProfileSchema.safeParse(company);
    if (!parsed.success) { setCompanyError(firstValidationMessage(parsed)); setCompanySuccess(""); return; }
    setCompanyBusy(true); setCompanyError(""); setCompanySuccess("");
    try {
      await saveCompany({ data: { ...parsed.data, companyId: active.companyId } });
      await refreshSettings();
      setCompanySuccess("Company Profile saved.");
      toast.success("Company Profile saved");
    } catch (error) {
      setCompanyError(error instanceof Error ? error.message : "Company Profile could not be saved.");
    } finally { setCompanyBusy(false); }
  };

  const submitProfile = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = myProfileSchema.safeParse(profile);
    if (!parsed.success) { setProfileError(firstValidationMessage(parsed)); setProfileSuccess(""); return; }
    setProfileBusy(true); setProfileError(""); setProfileSuccess("");
    try {
      await savePersonal({ data: parsed.data });
      await refreshSettings();
      setProfileSuccess("My Profile saved. Your sign-in email was not changed.");
      toast.success("My Profile saved");
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : "My Profile could not be saved.");
    } finally { setProfileBusy(false); }
  };

  const chooseLogo = (file: File | null) => {
    setLogoWarning(""); setCompanyError(""); setCompanySuccess("");
    if (!file) { setSelectedLogo(null); return; }
    const invalid = invoiceLogoFileError(file);
    if (invalid) { setSelectedLogo(null); setCompanyError(invalid); return; }
    setSelectedLogo(file);
  };

  const saveLogo = async () => {
    if (!selectedLogo) return;
    setLogoBusy(true); setCompanyError(""); setCompanySuccess(""); setLogoWarning("");
    const form = new FormData();
    form.set("companyId", active.companyId);
    form.set("logo", selectedLogo);
    try {
      const result = await uploadLogo({ data: form });
      setSelectedLogo(null);
      await refreshSettings();
      setCompanySuccess("Company logo saved.");
      if (result.warning) { setLogoWarning(result.warning); toast.warning(result.warning); }
      else toast.success("Company logo saved");
    } catch (error) {
      setCompanyError(error instanceof Error ? error.message : "The logo could not be saved. The previous logo is unchanged.");
    } finally { setLogoBusy(false); }
  };

  const removeLogo = async () => {
    if (!window.confirm("Remove the company logo from Settings and invoices?")) return;
    setLogoBusy(true); setCompanyError(""); setCompanySuccess(""); setLogoWarning("");
    try {
      const result = await deleteLogo({ data: { companyId: active.companyId } });
      setSelectedLogo(null);
      await refreshSettings();
      setCompanySuccess("Company logo removed.");
      if (result.warning) { setLogoWarning(result.warning); toast.warning(result.warning); }
      else toast.success("Company logo removed");
    } catch (error) {
      setCompanyError(error instanceof Error ? error.message : "The logo could not be removed.");
    } finally { setLogoBusy(false); }
  };

  if (settingsQuery.isPending) return <Card className="lg:col-span-2"><CardContent className="flex items-center gap-2 p-6 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading Company Profile and My Profile…</CardContent></Card>;
  if (settingsQuery.error || !data) return <Card className="lg:col-span-2"><CardContent className="space-y-3 p-6"><p role="alert" className="text-sm text-destructive">{settingsQuery.error instanceof Error ? settingsQuery.error.message : "Profile settings could not be loaded."}</p><Button variant="outline" onClick={() => void settingsQuery.refetch()}>Try again</Button></CardContent></Card>;

  const disabledCompany = !data.isOwner || companyBusy || logoBusy;
  const logoPreview = selectedLogoUrl || savedLogoUrl;
  return <>
    <Card id="company-profile" className="scroll-mt-20 lg:col-span-2">
      <CardHeader><CardTitle className="flex items-center gap-2"><Building2 className="h-5 w-5" />Company Profile</CardTitle><p className="text-xs text-muted-foreground">Business identity, contact details and invoice branding for {active.name}.{active.isSandbox ? " Changes stay inside this isolated sandbox." : ""}</p></CardHeader>
      <CardContent>
        <form className="space-y-5" onSubmit={(event) => void submitCompany(event)} aria-busy={companyBusy}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="company-name" label="Company name" value={company.name} disabled={disabledCompany} onChange={(value) => updateCompany("name", value)} autoComplete="organization" maxLength={200} />
            <Field id="company-phone" label="Business phone" value={company.phone} disabled={disabledCompany} onChange={(value) => updateCompany("phone", value)} type="tel" autoComplete="organization-tel" maxLength={40} />
            <Field id="company-email" label="Business email" value={company.email} disabled={disabledCompany} onChange={(value) => updateCompany("email", value)} type="email" autoComplete="organization-email" maxLength={320} />
            <Field id="company-street" label="Street address" value={company.streetAddress} disabled={disabledCompany} onChange={(value) => updateCompany("streetAddress", value)} autoComplete="organization-address-line1" maxLength={160} />
            <Field id="company-unit" label="Unit / suite" value={company.addressUnit} disabled={disabledCompany} onChange={(value) => updateCompany("addressUnit", value)} maxLength={40} />
            <Field id="company-city" label="City" value={company.city} disabled={disabledCompany} onChange={(value) => updateCompany("city", value)} maxLength={100} />
            <Field id="company-state" label="State" value={company.state} disabled={disabledCompany} onChange={(value) => updateCompany("state", value)} maxLength={80} />
            <Field id="company-postal" label="ZIP code" value={company.postalCode} disabled={disabledCompany} onChange={(value) => updateCompany("postalCode", value)} autoComplete="postal-code" maxLength={10} />
          </div>
          <div className="grid gap-4 rounded-lg border border-border p-4 md:grid-cols-[160px_1fr]">
            <div className="flex min-h-28 items-center justify-center rounded-md bg-muted/40 p-3">
              {logoPreview ? <img src={logoPreview} alt={selectedLogo ? "Selected company logo preview" : `${company.name} logo`} className="max-h-24 max-w-full object-contain" /> : <ImagePlus className="h-8 w-8 text-muted-foreground" aria-label="No company logo" />}
            </div>
            <div className="space-y-3">
              <div><Label htmlFor="company-logo">Company logo</Label><Input id="company-logo" type="file" accept="image/png,image/jpeg,image/webp" disabled={disabledCompany} onChange={(event) => { chooseLogo(event.target.files?.[0] ?? null); event.target.value = ""; }} /><p className="mt-1 text-xs text-muted-foreground">PNG, JPEG or WebP · 2 MB maximum · private company storage. Used by existing invoice branding.</p></div>
              <p className="truncate text-xs text-muted-foreground">{selectedLogo ? `Previewing: ${selectedLogo.name}` : data.logoName || "No logo saved"}</p>
              {data.isOwner && <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={!selectedLogo || logoBusy} onClick={() => void saveLogo()}>{logoBusy && selectedLogo ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}{logoBusy && selectedLogo ? "Saving logo…" : data.logoName ? "Replace logo" : "Upload logo"}</Button><Button type="button" variant="outline" disabled={!data.logoName || logoBusy} onClick={() => void removeLogo()}><Trash2 className="h-4 w-4" />{logoBusy && !selectedLogo ? "Removing…" : "Remove logo"}</Button></div>}
            </div>
          </div>
          <Feedback error={companyError} success={companySuccess} warning={logoWarning} />
          {data.isOwner ? <Button type="submit" disabled={companyBusy || logoBusy}>{companyBusy && <Loader2 className="h-4 w-4 animate-spin" />}{companyBusy ? "Saving…" : "Save Company Profile"}</Button> : <p className="text-xs text-muted-foreground">Only an owner of this company can edit Company Profile or its logo. You can edit My Profile below.</p>}
        </form>
      </CardContent>
    </Card>

    <Card id="my-profile" className="scroll-mt-20 lg:col-span-2">
      <CardHeader><CardTitle className="flex items-center gap-2"><UserRound className="h-5 w-5" />My Profile</CardTitle><p className="text-xs text-muted-foreground">Your own contact information. Private contact details are readable only by you.</p></CardHeader>
      <CardContent>
        <form className="space-y-5" onSubmit={(event) => void submitProfile(event)} aria-busy={profileBusy}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="my-name" label="Your name" value={profile.displayName} disabled={profileBusy} onChange={(value) => updateProfile("displayName", value)} autoComplete="name" maxLength={120} />
            <Field id="my-phone" label="Contact phone" value={profile.phone} disabled={profileBusy} onChange={(value) => updateProfile("phone", value)} type="tel" autoComplete="tel" maxLength={40} />
            <Field id="my-contact-email" label="Contact email" value={profile.contactEmail} disabled={profileBusy} onChange={(value) => updateProfile("contactEmail", value)} type="email" autoComplete="email" maxLength={320} />
            <div className="space-y-1.5"><Label htmlFor="my-authentication-email">Sign-in email</Label><Input id="my-authentication-email" type="email" value={data.authenticationEmail} disabled /><p className="text-xs text-muted-foreground">Not changed by this form. Use My Login &amp; Access for supported account recovery.</p></div>
            <Field id="my-street" label="Street address" value={profile.streetAddress} disabled={profileBusy} onChange={(value) => updateProfile("streetAddress", value)} autoComplete="address-line1" maxLength={160} />
            <Field id="my-unit" label="Unit / suite" value={profile.addressUnit} disabled={profileBusy} onChange={(value) => updateProfile("addressUnit", value)} autoComplete="address-line2" maxLength={40} />
            <Field id="my-city" label="City" value={profile.city} disabled={profileBusy} onChange={(value) => updateProfile("city", value)} autoComplete="address-level2" maxLength={100} />
            <Field id="my-state" label="State" value={profile.state} disabled={profileBusy} onChange={(value) => updateProfile("state", value)} autoComplete="address-level1" maxLength={80} />
            <Field id="my-postal" label="ZIP code" value={profile.postalCode} disabled={profileBusy} onChange={(value) => updateProfile("postalCode", value)} autoComplete="postal-code" maxLength={10} />
          </div>
          <Feedback error={profileError} success={profileSuccess} />
          <Button type="submit" disabled={profileBusy}>{profileBusy && <Loader2 className="h-4 w-4 animate-spin" />}{profileBusy ? "Saving…" : "Save My Profile"}</Button>
        </form>
      </CardContent>
    </Card>
  </>;
}
