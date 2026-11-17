import { Link } from "@tanstack/react-router";
import { Building2, ChevronDown, LogOut, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { signOut, useCompany } from "@/lib/company";
import { ROLES } from "@/lib/dashboard-layout";
import {useServerFn} from '@tanstack/react-start';
import {revokeNativeDevice} from '@/lib/mobile.functions';
import {toast} from 'sonner';

export function AccountMenu() {
  const revoke=useServerFn(revokeNativeDevice);
  const { displayName, email, companies, active, setActive } = useCompany();
  const roleLabel = ROLES.find((r) => r.id === active.role)?.label ?? active.role;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" aria-label="Account menu" className="crm-topbar-control max-w-56 gap-1">
          <Building2 className="h-4 w-4" /><span className="truncate">{active.name}</span><ChevronDown className="h-3.5 w-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="font-normal"><p className="font-semibold">{displayName}</p><p className="text-xs text-muted-foreground">{email} · {roleLabel}</p></DropdownMenuLabel>
        <DropdownMenuSeparator />
        {companies.length > 1 && <>
          <DropdownMenuLabel className="text-xs text-muted-foreground">Switch company</DropdownMenuLabel>
          {companies.map((c) => <DropdownMenuItem key={c.companyId} onClick={async()=>{const id=localStorage.getItem('native-installation');if(id){try{await revoke({data:{installationId:id}});}catch{toast.error('Reconnect to revoke device notifications before switching company.');return;}}setActive(c.companyId);}} className={c.companyId === active.companyId ? "font-semibold" : ""}>{c.name}</DropdownMenuItem>)}
          <DropdownMenuSeparator />
        </>}
        <DropdownMenuItem asChild><Link to="/dashboard/members"><UsersRound className="h-4 w-4" />Team & access</Link></DropdownMenuItem>
        <DropdownMenuItem asChild><Link to="/dashboard/mobile">Mobile & Privacy</Link></DropdownMenuItem>
        <DropdownMenuItem onClick={async()=>{const id=localStorage.getItem('native-installation');if(id){try{await revoke({data:{installationId:id}});localStorage.removeItem('native-installation');}catch{toast.error('Device revocation failed. Reconnect before signing out.');return;}}await signOut();}}><LogOut className="h-4 w-4" />Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
