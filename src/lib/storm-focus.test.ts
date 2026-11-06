import {expect,it} from 'vitest';
import {stormFocusSearch} from './storm-focus';
it('retains the exact affected point and neighborhood zoom',()=>expect(stormFocusSearch({lat:35.513,lng:-97.482,day:'yesterday'})).toEqual({lat:35.513,lng:-97.482,zoom:12,day:'yesterday'}));
it('radar alerts default to current window',()=>expect(stormFocusSearch({lat:33,lng:-96}).day).toBe('today'));