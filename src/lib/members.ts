import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";
import type { Role } from "@/lib/permissions";

export interface Member { user_id: string; role: Role; name: string; email: string }

/** Everyone in the active company with their display name. */
export function useMembers() {
  const { active } = useCompany();
  const [members, setMembers] = useState<Member[]>([]);
  const load = async () => {
    const { data: m } = await supabase.from("company_members").select("user_id, role").eq("company_id", active.companyId);
    const ids = (m ?? []).map((x) => x.user_id);
    const { data: p } = ids.length ? await supabase.from("profiles").select("id, display_name, email").in("id", ids) : { data: [] };
    setMembers((m ?? []).map((x) => { const pr = p?.find((y) => y.id === x.user_id); return { user_id: x.user_id, role: x.role as Role, name: pr?.display_name || pr?.email || "Member", email: pr?.email ?? "" }; }));
  };
  useEffect(() => { void load(); }, [active.companyId]);
  return { members, reload: load };
}
