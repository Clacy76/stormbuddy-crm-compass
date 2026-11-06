export interface OperationalFlags { stormy_enabled: boolean; ai_enabled: boolean; account_enabled: boolean }
export const DEFAULT_CONTROLS: OperationalFlags = {stormy_enabled:true,ai_enabled:true,account_enabled:true};
export function effectiveControls(rows: OperationalFlags[]): OperationalFlags {
 return rows.reduce((a,r)=>({stormy_enabled:a.stormy_enabled&&r.stormy_enabled,ai_enabled:a.ai_enabled&&r.ai_enabled,account_enabled:a.account_enabled&&r.account_enabled}),DEFAULT_CONTROLS);
}