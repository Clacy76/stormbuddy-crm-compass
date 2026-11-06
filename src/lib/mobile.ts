import {Capacitor} from '@capacitor/core';
import {safeExternalUrl} from './mobile-policy';
export const isNative=()=>Capacitor.isNativePlatform();
export function requireConnection(){if(typeof navigator!=='undefined'&&!navigator.onLine)throw new Error('Reconnect before saving. Keep this screen open to preserve unsaved changes.');}
export async function devicePhoto(source:'camera'|'photos'){
 requireConnection();
 if(!isNative())throw new Error('Use Add photos to choose a file in your browser.');
 const {Camera,CameraResultType,CameraSource}=await import('@capacitor/camera');
 const permission=await Camera.requestPermissions({permissions:[source==='camera'?'camera':'photos']});
 if(source==='camera'&&permission.camera!=='granted')throw new Error('Camera permission denied. Allow access in device settings.');
 const photo=await Camera.getPhoto({quality:85,resultType:CameraResultType.Uri,source:source==='camera'?CameraSource.Camera:CameraSource.Photos,saveToGallery:false});
 if(!photo.webPath)throw new Error('No photo selected');
 const response=await fetch(photo.webPath);const blob=await response.blob();
 return new File([blob],`inspection-${Date.now()}.${photo.format}`,{type:`image/${photo.format}`});
}
export async function currentLocation(){
 if(isNative()){const {Geolocation}=await import('@capacitor/geolocation');const p=await Geolocation.requestPermissions();if(p.location!=='granted'&&p.coarseLocation!=='granted')throw new Error('Location permission denied');return (await Geolocation.getCurrentPosition({enableHighAccuracy:false,timeout:15000})).coords;}
 return new Promise<GeolocationCoordinates>((resolve,reject)=>navigator.geolocation.getCurrentPosition(p=>resolve(p.coords),reject,{timeout:15000}));
}
export async function openExternal(value:string){const url=safeExternalUrl(value);if(!url)throw new Error('Unsupported link');if(isNative()&&url.startsWith('https:')){const {Browser}=await import('@capacitor/browser');await Browser.open({url});}else window.location.assign(url);}
export async function shareDocument(blob:Blob,name:string){
 if(blob.size>20*1024*1024)throw new Error('Document exceeds the 20 MB device sharing limit');
 if(!isNative()){const file=new File([blob],name,{type:blob.type});if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file]});return;}const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);return;}
 const [{Filesystem,Directory},{Share}]=await Promise.all([import('@capacitor/filesystem'),import('@capacitor/share')]);
 const data=await new Promise<string>((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]??'');r.onerror=reject;r.readAsDataURL(blob);});
 const path=`share-${crypto.randomUUID()}-${name.replace(/[^\w.-]/g,'_')}`;
 const saved=await Filesystem.writeFile({path,data,directory:Directory.Cache});
 try{await Share.share({files:[saved.uri],title:name});}finally{await Filesystem.deleteFile({path,directory:Directory.Cache});}
}