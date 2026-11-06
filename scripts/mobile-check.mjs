import fs from 'node:fs';
const r=JSON.parse(fs.readFileSync('mobile/release.json','utf8'));
const production=process.argv.includes('--production');
const failures=[];
if(r.origin!=='https://newlook.stormbuddy.co') failures.push('Only the fixed HTTPS CRM production origin is allowed');
if(!/^\d+\.\d+\.\d+$/.test(r.version)||!Number.isInteger(r.buildNumber)||r.buildNumber<1)failures.push('Valid version/build number required');
if(production){
 for(const key of ['iosBundleId','androidApplicationId'])if(!/^[a-zA-Z][\w]*(\.[\w]+)+$/.test(r[key])||/placeholder|^dev\./i.test(r[key]))failures.push(`Real existing store ${key} required`);
 for(const key of ['appleTeamId','androidSigningReference','privacyPolicyUrl'])if(!r[key])failures.push(`${key} required (reference only, never private keys)`);
 for(const key of ['associatedDomainVerified','storePolicyReviewed','accountDeletionOperationsVerified'])if(!r[key])failures.push(`${key} must be verified`);
 if(r.environment!=='production')failures.push('Production environment required');
 if(r.iosBundleId!==r.androidApplicationId)failures.push('Different existing IDs require platform-specific generated config before sync');
}
if(failures.length){console.error(failures.join('\n'));process.exit(1)}
console.log(production?'Production configuration validated':'Development configuration validated; NOT an existing-app release identity');