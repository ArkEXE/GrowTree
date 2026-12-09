import { z } from 'zod';
import rsp from './rsp.json';
import splicable from './splicable.json';
import farmable from './farmable.json';
import recipes from './splice-recipes.json';

export const rspSource = 'https://growtopiawiki.com/index.php?title=Rare_Seed_Pack&oldid=250170';
export const bundledCatalogVersion='growtopia-wiki-2026-12-09';
export const count = z.number().int().min(0).max(1_000_000);
const id = z.string().trim().min(1).max(200);
const text = z.string().max(4000);
export const quantity = z.number().min(0).max(1e9);
export const stamp = z.iso.datetime();
const asset = z.object({ path: z.string().regex(/^\/sprites\/[\w.-]+\.(png|webp|gif)$/i), source: z.url() });
export const itemSchema = z.object({
  id, name: id, parentId: count.optional(), seedId: count.optional(), itemIcon: asset.optional(), seedIcon: asset.optional(),
  rarity: count.optional(), growSeconds: count.optional(), maxFruit: count.optional(), hits: count.positive().optional(),
  pickaxeHits: count.positive().optional(), regenerationSeconds: count.optional(), mechanicsSource: z.url().optional(),
  rsp: z.boolean(), source: z.url().optional(), recipe: z.tuple([id,id]).optional(),
  spliceSource:z.url().optional(), recipeSource:z.url().optional(), farmabilitySource:z.url().optional(),
  seedDrop:z.enum(['documented','guide','never']).optional(),seedDropSource:z.url().optional(),
}).refine(item => !item.rsp || !!item.source, 'RSP membership needs a source')
  .refine(item=>!item.seedDrop||!!item.seedDropSource,'Seed drop status needs a source');
export const catalogSchema = z.array(itemSchema).max(10000).superRefine((items, ctx) => {
  for (const values of [items.map(x=>x.id),items.map(x=>x.name.toLowerCase()),items.flatMap(x=>x.parentId === undefined ? [] : [x.parentId]),items.flatMap(x=>x.seedId === undefined ? [] : [x.seedId])]) {
    const seen=new Set<string|number>();
    for(const value of values){
      if(seen.has(value))ctx.addIssue({code:'custom',message:'Duplicate catalog identity: '+value});
      seen.add(value);
    }
  }
});
const members = rsp.map(([name,rarity], index)=>({
  id: 'rsp-250170-' + (index+1), name:String(name), rarity, rsp:true, source:rspSource
}));
const facts = [
  {name:'Bathtub',hits:15,pickaxeHits:12,regenerationSeconds:5,growSeconds:2587,ingredients:['Toilet','White Block']},
  {name:'Toilet',hits:10,pickaxeHits:8,regenerationSeconds:5,growSeconds:553,ingredients:['Crappy Sign','Brown Block']},
  {name:'White Block',hits:8,pickaxeHits:6,regenerationSeconds:8,growSeconds:396,ingredients:['Bricks','Mushroom']},
  {name:'Black Block',hits:8,pickaxeHits:6,regenerationSeconds:8,growSeconds:184,ingredients:['Bricks','Cave Background']},
  {name:'Bricks',hits:5,pickaxeHits:4,regenerationSeconds:8,growSeconds:117,ingredients:['Rock','Grass']},
  {name:'Pepper Tree',hits:4,pickaxeHits:3,regenerationSeconds:5,growSeconds:105233,ingredients:['Palm Tree','Apple']},
];
const byName=new Map<string,z.input<typeof itemSchema>>(members.map(item=>[item.name,{...item,rarity:Number(item.rarity)}]));
for(const fact of facts){
  for(const name of [fact.name,...fact.ingredients]){
    if(!byName.has(name)) byName.set(name,{id:'wiki-'+name.toLowerCase().replaceAll(' ','-'),name,rsp:false});
  }
  const {name,ingredients,...mechanics}=fact;
  const [left,right]=ingredients.map(ingredient=>byName.get(ingredient)!.id);
  const source='https://growtopiawiki.com/w/'+name.replaceAll(' ','_');
  byName.set(name,{...byName.get(name)!,...mechanics,mechanicsSource:source,recipe:[left,right],recipeSource:source});
}
const wikiOrigin='https://growtopiawiki.com';
const keys=new Map([...byName.keys()].map(name=>[name.toLowerCase(),name]));
const wikiPaths=new Map<string,z.input<typeof itemSchema>>();
function sourcedItem(name:string,path:string):z.input<typeof itemSchema>{
  name=name.trim();
  const key=keys.get(name.toLowerCase())??name;
  const wikiPath=decodeURIComponent(path).split('#')[0];
  const existing=byName.get(key)??wikiPaths.get(wikiPath);
  if(existing){
    if(!existing.source){existing.source=wikiOrigin+path;}
    keys.set(name.toLowerCase(),existing.name);
    wikiPaths.set(wikiPath,existing);
    return existing;
  }
  const item={id:'wiki-page:'+wikiPath.slice(3),name,rsp:false,source:wikiOrigin+path};
  keys.set(name.toLowerCase(),name);
  byName.set(key,item);
  wikiPaths.set(wikiPath,item);
  return item;
}
for(const [name,path] of splicable.entries) sourcedItem(name,path).spliceSource=splicable.source;
for(const [name,path] of farmable.entries){
  const item=sourcedItem(name,path);
  item.farmabilitySource=farmable.source;
  item.seedDrop='guide';
  item.seedDropSource=farmable.source;
}
type PageLink=[string,string];
for(const [output,ingredients,guide] of recipes as [PageLink,[PageLink,PageLink],string][]){
  const item=sourcedItem(...output);
  const source=wikiOrigin+guide;
  if(!item.recipe){
    const [left,right]=ingredients.map(link=>sourcedItem(...link).id);
    item.recipe=[left,right];
    item.recipeSource=source;
  }
  item.spliceSource??=source;
}
const basicSeedSource=wikiOrigin+'/w/Mass_Producing';
for(const name of ['Lava','Dirt','Cave Background','Door','Rock','Bricks','Grass','Glass Pane','Window','Garbage','Wood Block']){
  const item=sourcedItem(name,'/w/'+name.replaceAll(' ','_'));
  item.seedDrop??='guide';
  item.seedDropSource??=basicSeedSource;
}
const sharedSeedSource=wikiOrigin+'/w/Glitch_Seeds';
for(const name of ['Card Block - Spade','Tangram Block A']){
  const item=sourcedItem(name,'/w/'+name.replaceAll(' ','_'));
  item.seedDrop='documented';
  item.seedDropSource=sharedSeedSource;
}
export const starterCatalog=catalogSchema.parse([...byName.values()]);
export const worldSchema = z.object({id,name:id,capacity:count,notes:text,tags:text});
export const plotSchema = z.object({
  id, worldId:id, itemId:id, trees:count, seeds:count, blocks:count, plantedAt:stamp.optional(),
  readyAt:stamp.optional(), notes:text, profileId:id.optional(),
});
export const quoteSchema = z.object({
  id,itemId:id,kind:z.enum(['seed','block','gear','consumable']),side:z.enum(['bid','ask']),
  wl:quantity, at:stamp, source:id, samples:count.optional(), confidence:z.enum(['manual','low','medium','high']).default('manual')
});
export const profileSchema = z.object({id,name:id,calibrationItemId:id.optional(),inputs:z.record(z.string(),z.union([z.string(),z.number(),z.boolean(),z.null()]))});
export const actualSchema = z.object({
  id,plotId:id,at:stamp,harvestBlocks:count,harvestSeeds:count,totalBreaks:count,breakSeeds:count, recoveredBlocks:count,
  replanted:count,fuel:count,food:count, snapshot:z.string().max(100000), itemId:id,worldName:id,
});
export const targetSchema = z.object({itemId:id,farms:count,trees:count.optional(),skip:z.boolean()});
const scenarioSchema=z.object({
  id,name:id,at:stamp,snapshot:z.string().max(150000),
  profit:z.number().optional(),retention:z.number().optional(),activeTotal:z.number().optional(),
});
export const stateSchema = z.object({
  version:z.literal(1),revision:count,items:catalogSchema,worlds:z.array(worldSchema),plots:z.array(plotSchema),
  quotes:z.array(quoteSchema),profiles:z.array(profileSchema),logs:z.array(actualSchema),targets:z.array(targetSchema),
  scenarios:z.array(scenarioSchema).max(1000).default([]),catalogVersion:id.optional()
}).superRefine((state,ctx)=>{
  const worlds=new Map(state.worlds.map(w=>[w.id,w]));
  const items=new Set(state.items.map(i=>i.id));
  const profiles=new Set(state.profiles.map(p=>p.id));
  const planted=new Map<string,number>();
  function issue(message:string){ctx.addIssue({code:'custom',message})}
  for(const group of [state.worlds,state.plots,state.quotes,state.profiles,state.logs,state.scenarios]) {
    if(new Set(group.map(x=>x.id)).size!==group.length) issue('Duplicate record ID');
  }
  if(new Set(state.targets.map(x=>x.itemId)).size!==state.targets.length) issue('Duplicate collection target');
  if(new Set(state.worlds.map(w=>w.name.toLowerCase())).size!==worlds.size) issue('World names must be unique');
  for(const p of state.plots){
    if(!worlds.has(p.worldId)||!items.has(p.itemId)||(p.profileId&&!profiles.has(p.profileId))) issue('Unknown plot reference');
    planted.set(p.worldId,(planted.get(p.worldId)??0)+p.trees);
  }
  for (const [key,total] of planted) if(total>(worlds.get(key)?.capacity??0)) issue('Planted trees exceed world capacity');
  for (const q of state.quotes) if(['seed','block'].includes(q.kind)&&!items.has(q.itemId)) issue('Unknown quote item');
  for (const t of state.targets) if(!items.has(t.itemId)) issue('Unknown target item');
  for (const item of state.items) if(item.recipe?.some(ingredient=>!items.has(ingredient))) issue('Unknown recipe ingredient');
});
export type State=z.infer<typeof stateSchema>;
export type Item=z.infer<typeof itemSchema>;
export type Quote=z.infer<typeof quoteSchema>;
export function withBundledCatalog(state:State):State {
  if(state.catalogVersion===bundledCatalogVersion)return state;
  const items=new Map(state.items.map(item=>[item.id,item]));
  const byName=new Map(state.items.map(item=>[item.name.toLowerCase(),item]));
  const byParentId=new Map(state.items.filter(item=>item.parentId!==undefined).map(item=>[item.parentId,item]));
  const ids=new Map(starterCatalog.map(item=>[item.id,(items.get(item.id)??byName.get(item.name.toLowerCase())??byParentId.get(item.parentId))?.id??item.id]));
  for(const entry of starterCatalog){
    const id=ids.get(entry.id)!;
    const saved=items.get(id);
    const recipe=entry.recipe?.map(ingredient=>ids.get(ingredient)??ingredient) as Item['recipe'];
    items.set(id,{...entry,recipe,...saved,id,rsp:entry.rsp||!!saved?.rsp,source:entry.rsp?entry.source:saved?.source??entry.source});
  }
  return stateSchema.parse({...state,items:[...items.values()],catalogVersion:bundledCatalogVersion});
}
export function profileInputs(profile:State['profiles'][number]|undefined,itemId:string){
  if(!profile||!profile.calibrationItemId||profile.calibrationItemId===itemId) return profile?.inputs;
  const calibrated=new Set(['fruit','direct','seed','returnRate','hits','bpm','eligibleBreakShare','breakOverride','foodReturn','guildReturn','guildFoodReturn','dcsQuantity','harvestCombined','harvestGems','breakGems','seedBid','seedAsk','blockBid']);
  return Object.fromEntries(Object.entries(profile.inputs).filter(([key])=>!calibrated.has(key)));
}
export const initialState:State={version:1,revision:0,items:starterCatalog,worlds:[],plots:[],quotes:[],profiles:[],logs:[],targets:[],scenarios:[],catalogVersion:bundledCatalogVersion};

export function plotActual(state: State, row: z.infer<typeof actualSchema>, readyAt?:string): State {
  const plot=state.plots.find(p=>p.id===row.plotId);
  if(!plot || plot.itemId!==row.itemId) throw new Error('Select an existing plot for the actuals.');
  return stateSchema.parse({...state,logs:[...state.logs,row],plots:state.plots.map(p=>p.id!==plot.id?p:{
    ...p,trees:row.replanted,seeds:p.seeds+row.harvestSeeds+row.breakSeeds-row.replanted,
    blocks:p.blocks+row.harvestBlocks+row.recoveredBlocks-row.totalBreaks,plantedAt:row.at,readyAt,
  })});
}
