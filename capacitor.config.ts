import type { CapacitorConfig } from '@capacitor/cli';
import release from './mobile/release.json';
const config: CapacitorConfig = {
 appId: release.androidApplicationId, appName:release.environment==='production'?'StormBuddy':'StormBuddy Development', webDir:'mobile/www',
 appendUserAgent:' StormBuddyNative/1',
 server:{url:release.origin,cleartext:false,allowNavigation:[],errorPath:'offline.html'},
 ios:{contentInset:'automatic',limitsNavigationsToAppBoundDomains:true},
 android:{allowMixedContent:false},
 plugins:{Keyboard:{resize:'native'},PushNotifications:{presentationOptions:['badge','sound','alert']}}
};
export default config;