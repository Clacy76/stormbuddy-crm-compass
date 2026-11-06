export const MOBILE_ORIGIN='https://newlook.stormbuddy.co';
export function safeNativePath(value:string){
 try{const u=new URL(value,MOBILE_ORIGIN);if(u.origin!==MOBILE_ORIGIN||u.username||u.password)return null;
 if(!/^\/(dashboard(?:\/|$)|home(?:\/|$)|auth(?:\/|$)|account-privacy(?:\/|$)|reset-password(?:\/|$))/.test(u.pathname))return null;
 return u.pathname+u.search;
 }catch{return null;}
}
export function safeExternalUrl(value:string){try{const u=new URL(value);return !u.username&&!u.password&&['https:','mailto:','tel:'].includes(u.protocol)?u.href:null;}catch{return null;}}
export function nativePurchaseAllowed(){return false;}
export function canAssociateDevice(userId:string,rowUserId:string,member:boolean,active:boolean){return userId===rowUserId&&member&&active;}