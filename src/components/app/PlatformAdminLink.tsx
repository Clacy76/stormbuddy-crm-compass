import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Activity, ShieldCheck } from 'lucide-react';
import { getPlatformRole } from '@/lib/platform-admin.functions';
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar';
export function PlatformAdminLink(){
 const {data}=useQuery({queryKey:['platform-role'],queryFn:()=>getPlatformRole(),staleTime:30000});
 if(!data)return null;
 return <SidebarMenu><SidebarMenuItem><SidebarMenuButton asChild tooltip="Super Admin"><Link to="/super-admin"><ShieldCheck/><span>Super Admin</span></Link></SidebarMenuButton></SidebarMenuItem>{data==='super_admin'&&<SidebarMenuItem><SidebarMenuButton asChild tooltip="System Status & Connections"><Link to="/dashboard/access"><Activity/><span>System Status</span></Link></SidebarMenuButton></SidebarMenuItem>}</SidebarMenu>;
}