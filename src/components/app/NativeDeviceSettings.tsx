import {useEffect,useRef,useState} from 'react';
import {useServerFn} from '@tanstack/react-start';
import {useCompany} from '@/lib/company';
import {mobileSetup,registerNativeDevice,revokeNativeDevice} from '@/lib/mobile.functions';
import {isNative} from '@/lib/mobile';
import {Capacitor} from '@capacitor/core';
import {Button} from '@/components/ui/button';
import {Bell,BellOff} from 'lucide-react';
export function NativeDeviceSettings(){
 const {active}=useCompany();const setup=useServerFn(mobileSetup),register=useServerFn(registerNativeDevice),revoke=useServerFn(revokeNativeDevice);
 const [status,setStatus]=useState('Notifications not enabled');const [busy,setBusy]=useState(false);
 const previous=useRef(active.companyId);
 useEffect(()=>{if(previous.current===active.companyId)return;previous.current=active.companyId;const installationId=localStorage.getItem('native-installation');if(installationId)void revoke({data:{installationId}}).then(()=>setStatus('Company changed. Enable notifications for this company.')).catch(()=>setStatus('Device revocation failed; notifications must be disabled before switching companies.'));},[active.companyId,revoke]);
 const enable=async()=>{setBusy(true);try{
 if(!isNative())throw new Error('Native notifications require the iOS or Android app. Web push is not configured.');
 if(!(await setup()).pushConfigured)throw new Error('APNs/FCM provider setup is required. No device registered.');
 const {PushNotifications}=await import('@capacitor/push-notifications');
 if((await PushNotifications.requestPermissions()).receive!=='granted')throw new Error('Notification permission denied. Use device settings to change it.');
 const installationId=localStorage.getItem('native-installation')??crypto.randomUUID();localStorage.setItem('native-installation',installationId);
 let success:Awaited<ReturnType<typeof PushNotifications.addListener>>|undefined;let failure:Awaited<ReturnType<typeof PushNotifications.addListener>>|undefined;
 try{let timeout:ReturnType<typeof setTimeout>|undefined;
 const token=await new Promise<string>((resolve,reject)=>{timeout=setTimeout(()=>reject(new Error('Push registration timed out')),15000);
 void (async()=>{success=await PushNotifications.addListener('registration',t=>{clearTimeout(timeout);resolve(t.value);});failure=await PushNotifications.addListener('registrationError',()=>{clearTimeout(timeout);reject(new Error('APNs/FCM registration failed'));});await PushNotifications.register();})().catch(error=>{clearTimeout(timeout);reject(error);});
 });await register({data:{companyId:active.companyId,installationId,platform:Capacitor.getPlatform()==='ios'?'ios':'android',token}});setStatus('Device registration saved. Delivery has not been tested.');}
 finally{await success?.remove();await failure?.remove();}
 }catch(e){setStatus(e instanceof Error?e.message:'Notifications unavailable');}finally{setBusy(false);}};
 return <section className="space-y-3 border-t border-border py-4"><h2 className="font-semibold">Device notifications</h2><p role="status" className="text-sm text-muted-foreground">{status}</p><div className="flex flex-wrap gap-2"><Button disabled={busy} onClick={()=>void enable()}><Bell/>Enable notifications</Button><Button variant="outline" disabled={busy} onClick={async()=>{const id=localStorage.getItem('native-installation');if(!id){setStatus('No device registration on this device');return;}try{await revoke({data:{installationId:id}});if(isNative()){const {PushNotifications}=await import('@capacitor/push-notifications');await PushNotifications.unregister();}localStorage.removeItem('native-installation');setStatus('Device registration removed');}catch{setStatus('Could not revoke this device. Try again while connected.');}}}><BellOff/>Disable</Button></div></section>;
}