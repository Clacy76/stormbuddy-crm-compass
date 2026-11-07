import {useEffect,useState} from 'react';
import {useRouter} from '@tanstack/react-router';
import {isNative,openExternal} from '@/lib/mobile';
import {safeNativePath,safeExternalUrl} from '@/lib/mobile-policy';
import {toast} from 'sonner';
export function NativeRuntime(){
 const router=useRouter();const [offline,setOffline]=useState(false);
 useEffect(()=>{
 setOffline(!navigator.onLine);
 const off=()=>setOffline(true),on=()=>setOffline(false);window.addEventListener('offline',off);window.addEventListener('online',on);
 const stopWrite=(event:Event)=>{if(!navigator.onLine){event.preventDefault();event.stopPropagation();toast.error('Reconnect before saving. Keep this screen open; changes are not queued offline.');}};
 document.addEventListener('submit',stopWrite,true);
 return()=>{window.removeEventListener('offline',off);window.removeEventListener('online',on);document.removeEventListener('submit',stopWrite,true);};
 },[]);
 useEffect(()=>{
 if(!isNative())return;
 document.documentElement.dataset['native']='true';
 const cleanup:Array<()=>void>=[];let disposed=false;
 const listen=async()=>{
 const [{App},{Keyboard},{Network}]=await Promise.all([import('@capacitor/app'),import('@capacitor/keyboard'),import('@capacitor/network')]);
 const handles=await Promise.all([
 App.addListener('backButton',({canGoBack})=>{const dialog=document.querySelector<HTMLElement>('[role="dialog"] [data-slot="dialog-close"], [role="dialog"] button[aria-label="Close"]');if(dialog){dialog.click();return;}if(canGoBack&&window.location.pathname!=='/dashboard')router.history.back();else void App.minimizeApp();}),
 App.addListener('appUrlOpen',({url})=>{const path=safeNativePath(url);if(!path){toast.error('This app link is not supported.');return;}if(new URL(url,'https://newlook.stormbuddy.co').searchParams.has('code')){toast.error('Native browser sign-in return is not configured. Use email and password.');return;}window.location.assign(path);}),
 Keyboard.addListener('keyboardWillShow',()=>{document.documentElement.dataset['keyboard']='open';document.activeElement?.scrollIntoView({block:'center'});}),
 Keyboard.addListener('keyboardWillHide',()=>{delete document.documentElement.dataset['keyboard'];}),
 Network.addListener('networkStatusChange',s=>setOffline(!s.connected))]);
 handles.forEach(h=>{if(disposed)void h.remove();else cleanup.push(()=>void h.remove());});
 const launch=await App.getLaunchUrl();const path=launch?.url?safeNativePath(launch.url):null;if(path&&!new URL(launch?.url??'').searchParams.has('code')&&path!==window.location.pathname+window.location.search)window.location.assign(path);
 };void listen().catch(()=>toast.error('Some device features are unavailable.'));
 const click=(event:MouseEvent)=>{const a=(event.target as Element)?.closest('a');if(!a)return;const url=new URL(a.href,location.origin);if(url.origin===location.origin)return;event.preventDefault();event.stopPropagation();if(safeExternalUrl(url.href))void openExternal(url.href).catch(()=>toast.error('Could not open this link.'));else toast.error('Unsupported external link');};
 document.addEventListener('click',click,true);
 return()=>{disposed=true;cleanup.forEach(fn=>fn());document.removeEventListener('click',click,true);delete document.documentElement.dataset['native'];};
 },[router]);
 return offline?<div role="status" className="mobile-offline border-b border-warning bg-card px-4 py-2 text-sm text-warning-ink">Offline — reconnect before saving or uploading. Keep unsaved screens open.</div>:null;
}