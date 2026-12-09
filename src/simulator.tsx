'use client';
import { useMemo,useState } from 'react';
import { project,reinvest, effects, mechanicsVersion, type CycleInput } from './cycle';
import { profileInputs,type State } from './model';
import { quoteIndex } from './prices';
import { download, fmt, ItemPicker, Metric, Sprite } from './ui';

export type Save=(state:State,message:string)=>Promise<boolean>;
const synthetic:CycleInput={trees:2450,target:2450,capacity:2450,fruit:2.7,direct:.1,seed:.25,returnRate:0};
const defaults:CycleInput={trees:0,target:0,capacity:2450};
const groups:{title:string;fields:[keyof CycleInput,string][]}[]=[
  {title:'Trees & harvest calibration',fields:[['trees','Planted trees'],['capacity','Capacity'],['target','Replant target'],['rarity','Rarity override'],['fruit','Mean blocks / tree'],['direct','Direct seed chance (0–1)'],['dcsQuantity','Blocks per DCS proc'],['harvestCombined','Combined extra blocks / tree'],['farmer','Farmer role level']]},
  {title:'Block allocation & break calibration',fields:[['loose','Existing loose blocks'],['sell','Set aside for sale'],['keep','Set aside to keep'],['initialBreakLimit','Initial block break limit'],['seed','Seed chance per break'],['returnRate','Baseline block return / break'],['eligibleBreakShare','Eligible break share for one extra-block item'],['breakOverride','Combined equipped block return'],['foodReturn','Total Lucky! block return'],['ances','Blue Ancestral level (blank = off)'],['builder','Builder role level']]},
  {title:'Breaking tool & session timing',fields:[['hits','Effective hits / block'],['pps','Punches / second'],['group','Blocks per punch group'],['occupancy','Group occupancy (0–1)'],['overhead','Handling seconds / block'],['bpm','Measured blocks / minute'],['harvestBpm','Trees harvested / minute'],['plantBpm','Trees replanted / minute'],['travel','Travel seconds'],['pauseAfter','Pause after active break seconds'],['pause','Pause duration in seconds'],['growSeconds','Growth seconds override']]},
  {title:'Consumables & WL price overrides',fields:[['fuelCap','Fuel activation cap'],['fuelOwned','Fuel Packs owned'],['foodCap','New Lucky! units cap'],['foodOwned','Lucky! units owned'],['foodRemaining','Existing Lucky! seconds'],['fuelAsk','Fuel Pack ask'],['foodAsk','Lucky! item ask'],['seedBid','Seed bid'],['seedAsk','Seed ask'],['blockBid','Block bid'],['guildCost','Guild potion allocated WL'],['guildSeconds','Guild buff seconds remaining at start of breaking'],['guildReturn','Total guild block return'],['guildFoodReturn','Total block return with guild and Lucky!'],['otherCost','Other expenses WL'],['harvestGems','Gems / tree'],['breakGems','Gems / break'],['gemBid','WL / gem']]},
];
const required=new Set(['trees','target','capacity']);
const toggles:[keyof CycleInput,string][]=[['fuel','Fuel Pack enabled'],['dcs','Dreamcatcher Staff'],['bbh','Buddy’s Block Head'],['wws','Winter Wishing Star'],['guild','Guild Potion – Blocks'],['rabbit','Rabbit’s Foot']];
const resultRows:[keyof ReturnType<typeof project>,string,number?][]=[
 ['harvested','Harvested blocks'],['harvestExtra','Extra harvest blocks'],['direct','Direct harvest seeds'],['initial','Initial blocks to break'],['left','Blocks kept'],['total','Total breaks'],['rebreaks','Repeated breaks'],['breakSeeds','Seeds from breaking'],['recovered','Seeds recovered'],['net','Net seeds'],['retention','Retention %',100],['buy','Whole seeds to buy'],['gems','Projected gems'],['harvestTime','Harvest minutes',1/60],['active','Breaking minutes',1/60],['plantTime','Planting minutes',1/60],['activeTotal','Active minutes',1/60],['session','Elapsed session minutes',1/60],['covered','Lucky! covered minutes',1/60],['fuelUsed','Expected Fuel Packs used'],['fuelBuy','Fuel Packs to buy'],['food','Lucky! units used'],['foodBuy','Lucky! units to buy'],['fuelCost','Fuel Pack cost · WL'],['foodCost','Lucky! item cost · WL'],['consumables','Total consumables · WL'],['replacement','Expected seed buyback · WL'],['gross','Gross proceeds · WL'],['expenses','Economic expenses · WL'],['profit','Net economic profit · WL'],['cash','Net cash flow · WL'],['hour','Net WL / active hour'],['day','Net WL / day'],
];
export function Simulator({state,save,plotId,initialItemId}:{state:State;save:Save;plotId?:string;initialItemId?:string}){
  const first=state.plots.find(p=>p.id===plotId);
  const [ids,setIds]=useState(first?[first.id]:[]);
  const [itemId,setItem]=useState(first?.itemId??initialItemId??state.items[0]?.id??'');
  const [input,setInput]=useState<CycleInput>(first?{
    ...defaults,...profileInputs(state.profiles.find(p=>p.id===first.profileId),first.itemId),
    trees:first.trees,target:first.trees,
    capacity:(state.worlds.find(w=>w.id===first.worldId)?.capacity??first.trees)-state.plots.filter(p=>p.worldId===first.worldId&&p.id!==first.id).reduce((n,p)=>n+p.trees,0)
  }:defaults);
  const [demo,setDemo]=useState(false);
  const [preset,setPreset]=useState('');
  const [cycles,setCycles]=useState(1);
  const [strategy,setStrategy]=useState('fixed');
  const item=state.items.find(x=>x.id===itemId);
  const price=useMemo(()=>quoteIndex(state.quotes),[state.quotes]);
  function change(key:keyof CycleInput,value:unknown){setInput(s=>({...s,[key]:value}))}
  function loadPlots(selected:string[]){
    const plots=state.plots.filter(p=>selected.includes(p.id));
    const lead=plots[0];
    if(!lead){setIds([]);return}
    const matching=plots.filter(p=>p.itemId===lead.itemId);
    const trees=matching.reduce((n,p)=>n+p.trees,0);
    const capacity=[...new Set(matching.map(p=>p.worldId))].reduce((n,id)=>n+(state.worlds.find(w=>w.id===id)?.capacity??0)-state.plots.filter(p=>p.worldId===id&&!matching.includes(p)).reduce((m,p)=>m+p.trees,0),0);
    const profile=state.profiles.find(p=>p.id===lead.profileId);
    setDemo(false);setIds(matching.map(p=>p.id));setItem(lead.itemId);
    setInput({...defaults,...profileInputs(profile,lead.itemId),trees,target:trees,capacity});
  }
  const stored=[
    price(itemId,'seed','bid'),price(itemId,'seed','ask'),price(itemId,'block','bid'),
    price('fuel','consumable','ask'),price(input.food??'none','consumable','ask')
  ] as const;
  const data=useMemo(()=>({
    ...input,rarity:input.rarity??(demo?undefined:item?.rarity),
    hits:input.hits??(!demo?input.tool==='pickaxe'?item?.pickaxeHits:!input.tool||input.tool==='fist'?item?.hits:undefined:undefined),
    growSeconds:input.growSeconds??(!demo?item?.growSeconds:undefined),
    seedBid:input.seedBid??stored[0]?.wl,seedAsk:input.seedAsk??stored[1]?.wl,blockBid:input.blockBid??stored[2]?.wl,
    fuelAsk:input.fuelAsk??stored[3]?.wl,foodAsk:input.foodAsk??stored[4]?.wl,
  }),[input,demo,item,stored[0],stored[1],stored[2],stored[3],stored[4]]); // eslint-disable-line react-hooks/exhaustive-deps
  const computed=useMemo(()=>{
    try{
      const result=project(data);
      const baseline=project({...data,harvester:'none',fuel:false,dcs:false,harvestCombined:undefined,farmer:0,builder:0,ances:undefined,bbh:false,wws:false,rabbit:false,guild:false,breakOverride:undefined,food:'none',foodRemaining:0});
      return {result,baseline,error:null};
    }catch(e){return {error:e instanceof Error?e.message:'Invalid cycle inputs'};}
  },[data]);
  const r=computed.result;
  const reinvested=useMemo(()=>{
    if(strategy!=='reinvest'||!r) return;
    try{return reinvest(data,cycles)}catch{return;}
  },[data,cycles,r,strategy]);
  const alternatives=useMemo(()=>{
    const options=[
      {name:'No Lucky! food',inputs:{...data,food:'none' as const}},
      {name:'Songpyeon',inputs:{...data,food:'song' as const,foodAsk:input.food==='song'?data.foodAsk:price('song','consumable','ask')?.wl}},
      {name:'Lucky Clover',inputs:{...data,food:'clover' as const,foodAsk:input.food==='clover'?data.foodAsk:price('clover','consumable','ask')?.wl}},
      {name:'Fuel Packs off',inputs:{...data,fuel:false,harvestCombined:undefined}},
      {name:'Fuel Packs on',inputs:{...data,fuel:true,harvestCombined:undefined}}
    ];
    return options.map(option=>{
      try{return {name:option.name,result:project(option.inputs),error:''};}
      catch(error){return {name:option.name,error:error instanceof Error?error.message:'Unsupported comparison'};}
    }).sort((a,b)=>(b.result?.profit??-Infinity)-(a.result?.profit??-Infinity));
  },[data,input.food,price]);
  function snapshot(){return {itemId:demo?null:itemId,plotIds:ids,synthetic:demo,mechanicsVersion,inputs:data,quotes:stored,result:r}}
  return <div className="stack">
    <div className="actions">
      <button className="btn" onClick={()=>{setInput(synthetic);setDemo(true);setIds([])}}>Load synthetic fixture</button>
      <button className="btn" onClick={()=>{setInput(defaults);setDemo(false);setIds([])}}>Reset</button>
      <button className="btn" disabled={!r} onClick={()=>download('growtree-cycle.json',JSON.stringify(snapshot(),null,2))}>Export report</button>
    </div>
    {demo&&<div className="notice">Synthetic fixture · 2,450 trees with hypothetical drop rates.</div>}
    <div className="split">
      <div className="stack">
        <section className="panel stack">
          <h2>Item & loadout</h2>
          <ItemPicker items={state.items} value={itemId} onChange={id=>{setItem(id);setIds([]);setDemo(false);setInput(defaults)}}/>
          <p>Catalog rarity {demo?'—':fmt(item?.rarity)} · Bare fist hits {demo?'—':fmt(item?.hits)} · Expected results use manual calibration. {!demo&&item?.mechanicsSource&&<a href={item.mechanicsSource}>Mechanics source</a>}</p>
          {!!state.plots.length&&<label>Load plots for the same item (Ctrl or Shift to select several)<select multiple value={ids} onChange={e=>loadPlots([...e.target.selectedOptions].map(o=>o.value))}>{state.plots.map(p=><option key={p.id} value={p.id}>{state.worlds.find(w=>w.id===p.worldId)?.name} · {state.items.find(i=>i.id===p.itemId)?.name}</option>)}</select></label>}
          <div className="form-grid">
            <label>Saved loadout<select value="" onChange={e=>{const p=state.profiles.find(x=>x.id===e.target.value);if(p)setInput(s=>({...defaults,trees:s.trees,target:s.target,capacity:s.capacity,...profileInputs(p,itemId)}))}}><option value="">Choose preset</option>{state.profiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
            <label>Preset name<input value={preset} onChange={e=>setPreset(e.target.value)}/></label>
          </div>
          <div className="actions">
            <button className="btn" disabled={!preset.trim()||!r||demo} onClick={()=>{
              const existing=state.profiles.find(p=>p.name.toLowerCase()===preset.trim().toLowerCase());
              const excluded=new Set(['trees','target','capacity','loose','rarity','sell','keep','initialBreakLimit','growSeconds']);
              const inputs=Object.fromEntries(Object.entries(input).filter(([key,value])=>!excluded.has(key)&&value!==undefined));
              void save({...state,profiles:[...state.profiles.filter(p=>p.id!==existing?.id),{id:existing?.id??crypto.randomUUID(),name:preset.trim(),calibrationItemId:itemId,inputs}]},'Loadout saved.');
            }}>Save loadout</button>
            <button className="btn" disabled={!r} onClick={()=>{
              if(!r) return;
              const scenario={id:crypto.randomUUID(),name:preset.trim()||'Scenario '+(state.scenarios.length+1),at:new Date().toISOString(),
                snapshot:JSON.stringify(snapshot()),profit:r.profit,retention:r.retention,activeTotal:r.activeTotal};
              void save({...state,scenarios:[...state.scenarios,scenario]},'Scenario snapshot saved.');
            }}>Save scenario</button>
          </div>
          <div className="form-grid">
            <label>Harvester<select value={input.harvester??'none'} onChange={e=>change('harvester',e.target.value)}><option value="none">None</option><option value="harvester">Harvester</option><option value="sorrows">Harvester Of Sorrows</option></select></label>
            <label>Breaking tool<select value={input.tool??'fist'} onChange={e=>change('tool',e.target.value)}><option value="fist">Bare fist</option><option value="pickaxe">Pickaxe</option><option value="rayman">Rayman’s Fist</option><option value="other">Other calibrated tool</option></select></label>
            <label>Lucky! consumable<select value={input.food??'none'} onChange={e=>change('food',e.target.value)}><option value="none">None</option><option value="song">Songpyeon</option><option value="clover">Lucky Clover</option></select></label>
            {toggles.map(([key,label])=><label key={key} className="inline"><input type="checkbox" checked={!!input[key]} onChange={e=>change(key,e.target.checked)}/>{label}</label>)}
          </div>
          <details><summary>Equipment sources</summary><div className="stack">{effects.map(effect=><div key={effect.id} className="inline"><Sprite/><a href={effect.source}>{effect.label}</a><small>{effect.stage} · {effect.status}</small></div>)}</div></details>
        </section>
        {groups.map((group,index)=><details key={group.title} className="panel" open={index===0?true:undefined}><summary>{group.title}</summary>
          <div className="form-grid">{group.fields.map(([key,label])=><label key={key}>{label}<input type="number" step="any" min="0" value={typeof input[key]==='number'?input[key]:''} placeholder={typeof data[key]==='number'?String(data[key]):'—'} onChange={e=>change(key,e.target.value===''?(required.has(key)?0:undefined):e.target.valueAsNumber)}/></label>)}</div>
          {index===3&&<p>Blank prices use saved quotes where available. Zero records an explicitly free input. {stored.some(q=>q?.stale)&&'Some available quotes are older than 7 days.'}</p>}
        </details>)}
      </div>
      <section className="panel stack">
        <h2>Cycle projection</h2>
        {computed.error&&<div className="notice error" role="alert">{computed.error}</div>}
        {r&&<>
          <div className="metrics"><Metric label="Net seeds" value={fmt(r.net)}/><Metric label="Net profit · WL" value={fmt(r.profit)}/><Metric label="Retention" value={r.retention===undefined?'Unknown':fmt(r.retention*100)+'%'}/></div>
          <div className="table-wrap"><table><thead><tr><th>Output</th><th>Current</th><th>No gear</th></tr></thead><tbody>{resultRows.map(([key,label,factor=1])=>{
            const current=r[key], baseline=computed.baseline?.[key];
            return <tr key={key}><td>{label}</td><td>{fmt(typeof current==='number'?current*factor:undefined)}</td><td>{fmt(typeof baseline==='number'?baseline*factor:undefined)}</td></tr>;
          })}</tbody></table></div>
          {!!r.warnings.length&&<ul className="muted">{r.warnings.map(w=><li key={w}>{w}</li>)}</ul>}
          {!!r.schedule.length&&<details><summary>Lucky! activation schedule</summary>{r.schedule.map((s,i)=><p key={i}>{fmt(s.elapsedAt/60)} elapsed minutes · {s.units} activation(s), repeating every 30 minutes when continuously needed</p>)}</details>}
          <div className="form-grid">
            <label>Cycle plan<select value={strategy} onChange={e=>setStrategy(e.target.value)}><option value="fixed">Fixed replant target</option><option value="reinvest">Reinvest up to capacity</option></select></label>
            <label>Cycles<input type="number" min="1" max="365" value={cycles} onChange={e=>setCycles(Math.max(1,Math.min(365,Math.floor(Number(e.target.value)))))}/></label>
          </div>
          {strategy==='fixed'?<p>{cycles} repeated cycles after selling surplus or buying deficits each cycle · {fmt(r.net===undefined?undefined:r.net*cycles)} net seeds · {fmt(r.profit===undefined?undefined:r.profit*cycles)} WL. Consumable availability resets each cycle.</p>:
            reinvested?.steps.length?<details><summary>{fmt(reinvested.steps.at(-1)?.next)} trees after cycle {reinvested.steps.length}</summary>
              <p>Expected seed accounting with whole replant quantities. Loose seed surplus carries over. Throughput and consumable assumptions reset each cycle. {reinvested.incomplete&&'A later cycle needs more calibration.'}</p>
              <div className="table-wrap"><table><thead><tr><th>Cycle</th><th>Starting trees</th><th>Replanted</th><th>Loose seed balance</th></tr></thead><tbody>{reinvested.steps.map(s=><tr key={s.cycle}><td>{s.cycle}</td><td>{fmt(s.trees)}</td><td>{fmt(s.next)}</td><td>{fmt(s.seedsRemaining)}</td></tr>)}</tbody></table></div>
            </details>:<p>Reinvestment needs calibrated harvest and break yields.</p>}
        </>}
      </section>
    </div>
    <section className="panel stack"><h2>Compare consumables and saved scenarios</h2><p>Consumable comparisons use the same timed return calibration for Songpyeon and Lucky Clover.</p><div className="table-wrap"><table><thead><tr><th>Scenario</th><th>Net WL</th><th>Retention %</th><th>Active minutes</th><th>Details</th></tr></thead><tbody>
      {alternatives.map(s=><tr key={s.name}><td>{s.name}</td><td>{fmt(s.result?.profit)}</td><td>{fmt(s.result?.retention===undefined?undefined:s.result.retention*100)}</td><td>{fmt(s.result?.activeTotal===undefined?undefined:s.result.activeTotal/60)}</td><td>{s.error||'Current input estimates'}</td></tr>)}
      {[...state.scenarios].reverse().map(s=><tr key={s.id}><td>{s.name}</td><td>{fmt(s.profit)}</td><td>{fmt(s.retention===undefined?undefined:s.retention*100)}</td><td>{fmt(s.activeTotal===undefined?undefined:s.activeTotal/60)}</td>
        <td><div className="actions"><button className="btn" onClick={()=>download('growtree-scenario-'+s.id+'.json',s.snapshot)}>Export snapshot</button><button className="btn danger" onClick={()=>{if(confirm('Delete this saved scenario?'))void save({...state,scenarios:state.scenarios.filter(row=>row.id!==s.id)},'Scenario deleted.')}}>Delete</button></div></td></tr>)}
    </tbody></table></div></section>
  </div>
}
