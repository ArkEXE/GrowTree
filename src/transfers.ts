import { parse } from 'csv-parse/browser/esm/sync';
import { quoteSchema, worldSchema, plotSchema, type State } from './model';
import { parsePrice } from './prices';

type Row=Record<string,string>;
function rows(input:string):Row[]{
  return parse(input,{columns:true,bom:true,skip_empty_lines:true,trim:true,max_record_size:100000}) as Row[];
}
function csvCell(value:unknown){
  const str=String(value??'');
  return '"'+str.replaceAll('"','""')+'"';
}
export function csv(data:Record<string,unknown>[],keys:string[]){
  return [keys.map(csvCell).join(','),...data.map(row=>keys.map(k=>csvCell(row[k])).join(','))].join('\r\n');
}
export const worldColumns=['world','capacity','itemId','trees','seeds','blocks','plantedAt','readyAt','tags','worldNotes','notes','profileId'];
export function exportFarms(state:State){
  return csv(state.worlds.flatMap(w=>{
    const plots=state.plots.filter(p=>p.worldId===w.id);
    const world={world:w.name,capacity:w.capacity,tags:w.tags,worldNotes:w.notes};
    return plots.length?plots.map(p=>({...p,...world})):[world];
  }),worldColumns);
}
export function importFarms(state:State,input:string){
  const worlds=[...state.worlds],plots=[...state.plots];
  const map=new Map(worlds.map(w=>[w.name.toLowerCase(),w]));
  const imported=new Map<string,number>();
  const seen=new Set<string>();
  for(const row of rows(input)){
    const key=row.world?.toLowerCase();
    const capacity=Number(row.capacity||NaN);
    if(imported.has(key)&&imported.get(key)!==capacity) throw new Error('Inconsistent world capacity in CSV.');
    imported.set(key,capacity);
    const existing=map.get(key);
    const w=worldSchema.parse({...existing,id:existing?.id??crypto.randomUUID(),name:row.world,capacity,tags:row.tags??'',notes:row.worldNotes??''});
    if(!existing){map.set(key,w);worlds.push(w)}
    else if(existing.capacity!==w.capacity) throw new Error('Existing world capacity differs. Edit the world before importing.');
    if(!row.itemId) continue;
    const identity=[key,row.itemId,row.trees,row.seeds,row.blocks,row.plantedAt,row.readyAt,row.notes,row.profileId].join('\0');
    if(seen.has(identity)) throw new Error('Duplicate plot row in CSV.');
    seen.add(identity);
    const p=plotSchema.parse({id:crypto.randomUUID(),worldId:w.id,itemId:row.itemId,trees:Number(row.trees||0),seeds:Number(row.seeds||0),blocks:Number(row.blocks||0),notes:row.notes??'',plantedAt:row.plantedAt||undefined,readyAt:row.readyAt||undefined,profileId:row.profileId||undefined});
    if(plots.some(existingPlot=>JSON.stringify({...existingPlot,id:''})===JSON.stringify({...p,id:''}))) throw new Error('An identical plot already exists.');
    plots.push(p);
  }
  return {...state,worlds,plots};
}
export function importQuotes(state:State,input:string){
  const quotes=[...state.quotes],keys=new Set(quotes.map(q=>[q.itemId,q.kind,q.side,q.wl,q.source,q.at].join('\0')));
  for(const row of rows(input)){
    const q=quoteSchema.parse({id:crypto.randomUUID(),itemId:row.itemId,kind:row.kind,side:row.side,wl:parsePrice(row.offer??''),at:row.at||new Date().toISOString(),source:row.source||'CSV manual',samples:row.samples?Number(row.samples):undefined,confidence:row.confidence||'manual'});
    const key=[q.itemId,q.kind,q.side,q.wl,q.source,q.at].join('\0');
    if(!keys.has(key)){keys.add(key);quotes.push(q)}
  }
  return {...state,quotes};
}
