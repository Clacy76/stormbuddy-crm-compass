export const MOBILE_ORIGIN='https://newlook.stormbuddy.co';
export function safeNativePath(value:string){
 try{const u=new URL(value,MOBILE_ORIGIN);if(u.origin!==MOBILE_ORIGIN||u.username||u.password)return null;
 if(!/^\/(dashboard(?:\/|$)|home(?:\/|$)|auth(?:\/|$)|account-privacy(?:\/|$)|reset-password(?:\/|$)|sign\/[\w-]+$|crew\/[\w-]+$|qxo-demo$|sandbox\/(?:handoff|redeem)$|(?:team-invite|admin-invite)\/[A-Fa-f0-9]{64}$|join\/[A-Fa-f0-9]{48}$)/.test(u.pathname))return null;
 return u.pathname+u.search;
 }catch{return null;}
}
export function safeExternalUrl(value:string){try{const u=new URL(value);return !u.username&&!u.password&&['https:','mailto:','tel:'].includes(u.protocol)?u.href:null;}catch{return null;}}
export function nativePurchaseAllowed(){return false;}
export function canAssociateDevice(userId:string,rowUserId:string,member:boolean,active:boolean){return userId===rowUserId&&member&&active;}/** Paths the iOS app claims as universal links; must match safeNativePath. */
export const UNIVERSAL_LINK_PATHS=['/dashboard','/dashboard/*','/home','/home/*','/auth','/auth/*','/account-privacy','/reset-password','/sign/*','/crew/*','/qxo-demo','/sandbox/handoff','/sandbox/redeem','/team-invite/*','/admin-invite/*','/join/*'];
export function parseAppIds(raw:string|undefined){return (raw??'').split(',').map(v=>v.trim()).filter(v=>/^[A-Z0-9]{10}\.[a-zA-Z][\w-]*(\.[\w-]+)*$/.test(v)&&!/placeholder/i.test(v));}
export function appleAppSiteAssociation(appIds:string[]){return {applinks:{details:[{appIDs:appIds,components:UNIVERSAL_LINK_PATHS.map(p=>({'/':p}))}]},webcredentials:{apps:appIds}};}
