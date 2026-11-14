import {describe,it,expect} from 'vitest';
import {safeNativePath,safeExternalUrl,nativePurchaseAllowed,canAssociateDevice} from './mobile-policy';
describe('native boundaries',()=>{
 it('allows only production CRM deep links',()=>{expect(safeNativePath('https://newlook.stormbuddy.co/dashboard/leads/L-1')).toBe('/dashboard/leads/L-1');expect(safeNativePath('https://evil.test/dashboard')).toBeNull();expect(safeNativePath('//evil.test/auth')).toBeNull();});
 it('rejects privileged API and script navigation',()=>{expect(safeNativePath('/api/public/billing/entitlement')).toBeNull();expect(safeExternalUrl('javascript:alert(1)')).toBeNull();expect(safeExternalUrl('https://user:password@evil.test')).toBeNull();});
 it('does not enable digital purchasing',()=>expect(nativePurchaseAllowed()).toBe(false));
 it('device requires own active tenant membership',()=>{expect(canAssociateDevice('u','u',true,true)).toBe(true);expect(canAssociateDevice('u','v',true,true)).toBe(false);expect(canAssociateDevice('u','u',false,true)).toBe(false);expect(canAssociateDevice('u','u',true,false)).toBe(false);});
});import {parseAppIds,appleAppSiteAssociation} from './mobile-policy';
describe('universal links',()=>{
 it('allows signing, crew and demo links but not arbitrary paths',()=>{expect(safeNativePath('https://newlook.stormbuddy.co/sign/abc-123')).toBe('/sign/abc-123');expect(safeNativePath('/crew/tok_1')).toBe('/crew/tok_1');expect(safeNativePath('/super-admin')).toBeNull();expect(safeNativePath('/sign/a/../../api')).toBeNull();});
 it('preserves same-origin PKCE email-link returns without allowing another origin',()=>{expect(safeNativePath('https://newlook.stormbuddy.co/auth?code=pkce-code&redirect=%2Fteam-invite%2FABC')).toBe('/auth?code=pkce-code&redirect=%2Fteam-invite%2FABC');expect(safeNativePath('https://evil.test/auth?code=stolen')).toBeNull();});
 it('accepts only real TEAMID.bundle ids',()=>{expect(parseAppIds('ABCDE12345.com.stormbuddy.app, dev.stormbuddy.placeholder, ABCDE12345.dev.stormbuddy.placeholder')).toEqual(['ABCDE12345.com.stormbuddy.app']);expect(parseAppIds(undefined)).toEqual([]);});
 it('builds the association file for supplied ids only',()=>{const f=appleAppSiteAssociation(['ABCDE12345.com.stormbuddy.app']);expect(f.applinks.details[0]!.appIDs).toEqual(['ABCDE12345.com.stormbuddy.app']);expect(f.applinks.details[0]!.components.map(c=>c['/'])).toContain('/sign/*');});
});
