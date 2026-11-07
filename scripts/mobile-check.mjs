import fs from 'node:fs';
const r=JSON.parse(fs.readFileSync('mobile/release.json','utf8'));
const production=process.argv.includes('--production');
const failures=[];
const android=fs.readFileSync('android/app/build.gradle','utf8');const ios=fs.readFileSync('ios/App/App.xcodeproj/project.pbxproj','utf8');
if(r.origin!=='https://newlook.stormbuddy.co') failures.push('Only the fixed HTTPS CRM production origin is allowed');
if(!/^\d+\.\d+\.\d+$/.test(r.version)||!Number.isInteger(r.buildNumber)||r.buildNumber<1)failures.push('Valid version/build number required');
const ent=fs.readFileSync('ios/App/App/App.entitlements','utf8');const priv=fs.readFileSync('ios/App/App/PrivacyInfo.xcprivacy','utf8');
if(!ent.includes('<key>com.apple.developer.associated-domains</key>')||!ent.includes('applinks:newlook.stormbuddy.co'))failures.push('Associated domains entitlement must claim applinks:newlook.stormbuddy.co');
if(!priv.includes('NSPrivacyCollectedDataTypePhotosorVideos')||/<key>NSPrivacyTracking<\/key><true/.test(priv))failures.push('Privacy manifest must declare collected data and no tracking');
if(production){
 if(!r.pushConfigured||!ent.includes('aps-environment'))failures.push('Push needs APNs key, Firebase config and aps-environment entitlement');
 if(!android.includes(`applicationId "${r.androidApplicationId}"`)||!ios.includes(`PRODUCT_BUNDLE_IDENTIFIER = ${r.iosBundleId};`))failures.push('Platform identities do not match release configuration; prepare in development after restoring existing IDs');
 if(!android.includes(`versionCode ${r.buildNumber}`)||!ios.includes(`CURRENT_PROJECT_VERSION = ${r.buildNumber};`))failures.push('Platform version counters must match release configuration');
 for(const key of ['iosBundleId','androidApplicationId'])if(!/^[a-zA-Z][\w]*(\.[\w]+)+$/.test(r[key])||/placeholder|^dev\./i.test(r[key]))failures.push(`Real existing store ${key} required`);
 for(const key of ['appleTeamId','androidSigningReference','privacyPolicyUrl'])if(!r[key])failures.push(`${key} required (reference only, never private keys)`);
 for(const key of ['associatedDomainVerified','storePolicyReviewed','accountDeletionOperationsVerified'])if(!r[key])failures.push(`${key} must be verified`);
 if(r.environment!=='production')failures.push('Production environment required');
}
if(failures.length){console.error(failures.join('\n'));process.exit(1)}
console.log(production?'Production configuration validated':'Development configuration validated; NOT an existing-app release identity');