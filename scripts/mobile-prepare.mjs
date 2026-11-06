import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
execFileSync('bun',['scripts/mobile-check.mjs',...(process.argv.includes('--production')?['--production']:[])],{stdio:'inherit'});
const r=JSON.parse(fs.readFileSync('mobile/release.json','utf8'));
const config='ios/App/App.xcodeproj/project.pbxproj';let ios=fs.readFileSync(config,'utf8');
ios=ios.replace(/PRODUCT_BUNDLE_IDENTIFIER = [^;]+;/g,`PRODUCT_BUNDLE_IDENTIFIER = ${r.iosBundleId};`).replace(/MARKETING_VERSION = [^;]+;/g,`MARKETING_VERSION = ${r.version};`).replace(/CURRENT_PROJECT_VERSION = [^;]+;/g,`CURRENT_PROJECT_VERSION = ${r.buildNumber};`);
fs.writeFileSync(config,ios);
let android=fs.readFileSync('android/app/build.gradle','utf8').replace(/namespace = "[^"]+"/,`namespace = "${r.androidApplicationId}"`).replace(/applicationId "[^"]+"/,`applicationId "${r.androidApplicationId}"`).replace(/versionCode \d+/,`versionCode ${r.buildNumber}`).replace(/versionName "[^"]+"/,`versionName "${r.version}"`);
fs.writeFileSync('android/app/build.gradle',android);
const javaFiles=fs.readdirSync('android/app/src/main/java',{recursive:true}).filter(p=>String(p).endsWith('MainActivity.java'));
for(const p of javaFiles){const full=`android/app/src/main/java/${p}`;const source=fs.readFileSync(full,'utf8').replace(/package [^;]+;/,`package ${r.androidApplicationId};`);const target=`android/app/src/main/java/${r.androidApplicationId.replaceAll('.','/')}/MainActivity.java`;fs.mkdirSync(target.substring(0,target.lastIndexOf('/')),{recursive:true});fs.writeFileSync(target,source);if(full!==target)fs.unlinkSync(full);}
execFileSync('bunx',['cap','sync'],{stdio:'inherit'});
const iosConfigPath='ios/App/App/capacitor.config.json';const iosConfig=JSON.parse(fs.readFileSync(iosConfigPath,'utf8'));iosConfig.appId=r.iosBundleId;fs.writeFileSync(iosConfigPath,JSON.stringify(iosConfig,null,2));