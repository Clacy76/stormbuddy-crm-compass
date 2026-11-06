export function stormFocusSearch(report:{lat:number;lng:number;day?:string;time?:string}) {
 return {lat:report.lat,lng:report.lng,zoom:12,day:report.day==='yesterday'?'yesterday' as const:'today' as const};
}