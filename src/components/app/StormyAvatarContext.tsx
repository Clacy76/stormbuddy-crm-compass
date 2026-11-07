import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useCompanyOptional } from "@/lib/company";
import { avatarArt, avatarById, resolveAvatarId, type StormyAvatarId } from "@/lib/stormy-avatars";

interface State {
  avatarId: StormyAvatarId; userChoice: StormyAvatarId | null; companyDefault: StormyAvatarId | null;
  saveMine: (id: StormyAvatarId | null) => Promise<string | null>;
  saveDefault: (id: StormyAvatarId) => Promise<string | null>;
}
const Ctx = createContext<State | null>(null);

/** Per-user, per-company Stormy look. Visual only — never changes Stormy's agent, memory, permissions or voice. */
export function StormyAvatarProvider({ children }: { children: ReactNode }) {
  const company = useCompanyOptional();
  const companyId = company?.active.companyId; const userId = company?.userId;
  const [userChoice, setUserChoice] = useState<StormyAvatarId | null>(null);
  const [companyDefault, setCompanyDefault] = useState<StormyAvatarId | null>(null);
  useEffect(() => {
    setUserChoice(null); setCompanyDefault(null);
    if (!companyId || !userId) return;
    void supabase.from("stormy_avatar_prefs").select("avatar").eq("company_id", companyId).eq("user_id", userId).maybeSingle()
      .then(({ data }) => setUserChoice((data?.avatar as StormyAvatarId) ?? null));
    void supabase.from("stormy_avatar_defaults").select("avatar").eq("company_id", companyId).maybeSingle()
      .then(({ data }) => setCompanyDefault((data?.avatar as StormyAvatarId) ?? null));
  }, [companyId, userId]);

  const saveMine = useCallback(async (id: StormyAvatarId | null) => {
    if (!companyId || !userId) return "Not signed in";
    const { error } = id
      ? await supabase.from("stormy_avatar_prefs").upsert({ company_id: companyId, user_id: userId, avatar: id, updated_at: new Date().toISOString() })
      : await supabase.from("stormy_avatar_prefs").delete().eq("company_id", companyId).eq("user_id", userId);
    if (!error) setUserChoice(id);
    return error?.message ?? null;
  }, [companyId, userId]);
  const saveDefault = useCallback(async (id: StormyAvatarId) => {
    if (!companyId || !userId) return "Not signed in";
    const { error } = await supabase.from("stormy_avatar_defaults").upsert({ company_id: companyId, avatar: id, updated_by: userId, updated_at: new Date().toISOString() });
    if (!error) setCompanyDefault(id);
    return error?.message ?? null;
  }, [companyId, userId]);

  return <Ctx.Provider value={{ avatarId: resolveAvatarId(userChoice, companyDefault), userChoice, companyDefault, saveMine, saveDefault }}>{children}</Ctx.Provider>;
}

export function useStormyAvatar() {
  const c = useContext(Ctx);
  return c ?? { avatarId: "classic" as StormyAvatarId, userChoice: null, companyDefault: null, saveMine: async () => "Unavailable", saveDefault: async () => "Unavailable" };
}

/** Stormy's picture, using the signed-in user's chosen look. */
export function StormyAvatarImg({ className, decorative = true }: { className?: string; decorative?: boolean }) {
  const { avatarId } = useStormyAvatar();
  return <img src={avatarArt(avatarId)} alt={decorative ? "" : `Stormy (${avatarById(avatarId).name})`} loading="lazy" width={816} height={816} className={`object-contain ${className ?? ""}`} />;
}
