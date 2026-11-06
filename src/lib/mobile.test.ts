import {describe,it,expect,vi,afterEach} from 'vitest';
import {devicePhoto,currentLocation,requireConnection} from './mobile';
vi.mock('@capacitor/core',()=>({Capacitor:{isNativePlatform:()=>false}}));
afterEach(()=>vi.restoreAllMocks());
describe('device failure paths',()=>{
 it('blocks writes without a connection',()=>{vi.spyOn(navigator,'onLine','get').mockReturnValue(false);expect(()=>requireConnection()).toThrow('Reconnect before saving');});
 it('does not claim camera capture in web fallback',async()=>{await expect(devicePhoto('camera')).rejects.toThrow('Use Add photos');});
 it('surfaces user-denied location without fabricated coordinates',async()=>{Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition:(_s:unknown,f:(e:Error)=>void)=>f(new Error('Permission denied'))}});await expect(currentLocation()).rejects.toThrow('Permission denied');});
});