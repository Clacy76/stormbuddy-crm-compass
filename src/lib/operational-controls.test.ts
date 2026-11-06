import { describe,it,expect } from 'vitest';
import { DEFAULT_CONTROLS,effectiveControls } from './operational-controls';
describe('administrative switches',()=>{
 it('preserves enabled accounts by default',()=>expect(effectiveControls([])).toEqual(DEFAULT_CONTROLS));
 it('Stormy alone can be disabled without disabling other AI',()=>expect(effectiveControls([{...DEFAULT_CONTROLS,stormy_enabled:false}])).toEqual({...DEFAULT_CONTROLS,stormy_enabled:false}));
 it('a tenant cannot override a global AI shutdown',()=>expect(effectiveControls([{...DEFAULT_CONTROLS,ai_enabled:false},DEFAULT_CONTROLS]).ai_enabled).toBe(false));
 it('tenant suspension denies account access',()=>expect(effectiveControls([DEFAULT_CONTROLS,{...DEFAULT_CONTROLS,account_enabled:false}]).account_enabled).toBe(false));
 it('restoring the saved flags restores access',()=>expect(effectiveControls([DEFAULT_CONTROLS,DEFAULT_CONTROLS]).account_enabled).toBe(true));
});