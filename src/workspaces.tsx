'use client';
import { useMemo,useState } from 'react';
import { mechanicsVersion,project,type CycleInput } from './cycle';
import { planMass,type PlanNode } from './massing';
import { profileInputs,type State } from './model';
import type { farmProjections } from './portfolio';
import { parsePrice,quoteIndex } from './prices';
import type { Save } from './simulator';
import { csv } from './transfers';
import { date,download,Empty,fmt,ItemName,ItemPicker,Metric,Sprite } from './ui';

export function Collection({state,save,projections,allItems=false,openItem}:{state:State;save:Save;projections:ReturnType<typeof farmProjections>;allItems?:boolean;openItem:(id:string,dest:'Simulator'|'Massing')=>void}){
  const [query,setQuery]=useState('');
  const [filter,setFilter]=useState('all');
  const [sort,setSort]=useState('name');
  const [kind,setKind]=useState('all');
  const [page,setPage]=useState(0);
  const [editing,setEditing]=useState<State['targets'][number]>();
  const grouped=useMemo(()=>{
    const rows=new Map<string,typeof projections>();
    for(const p of projections){const group=rows.get(p.plot.itemId)??[];group.push(p);rows.set(p.plot.itemId,group)}
    return rows;
  },[projections]);
  const targetById=new Map(state.targets.map(t=>[t.itemId,t]));
  const itemById=new Map(state.items.map(i=>[i.id,i]));
  const rows=state.items.filter(i=>allItems||i.rsp).map(item=>{
    const assigned=targetById.get(item.id);
    const target=assigned??{itemId:item.id,farms:2,skip:false};
    const farms=grouped.get(item.id)??[];
    const worlds=new Set(farms.filter(p=>p.plot.trees>0).map(p=>p.plot.worldId)).size;
    const planted=farms.reduce((n,p)=>n+p.plot.trees,0);
    const status=!assigned&&!item.rsp?'No target':target.skip?'Skipped':worlds>=target.farms&&planted>=(target.trees??0)?'Complete':worlds?'Partial':'Missing';
    function combine(key:'net'|'profit'|'activeTotal'|'consumables'){
      return farms.length&&farms.every(p=>p.result?.[key]!==undefined)?farms.reduce((n,p)=>n+(p.result?.[key]??0),0):undefined;
    }
    return {item,target,worlds,planted,status,net:combine('net'),profit:combine('profit'),active:combine('activeTotal'),cost:combine('consumables')};
  });
  const visible=rows.filter(r=>r.item.name.toLowerCase().includes(query.trim().toLowerCase())&&(
    kind==='all'||(kind==='splice'&&!!(r.item.recipe||r.item.spliceSource))||(kind==='recipe'&&!!r.item.recipe)||
    (kind==='seed'&&(r.item.seedDrop==='documented'||r.item.seedDrop==='guide'))||(kind==='farmable'&&!!r.item.farmabilitySource)||
    (kind==='non-rsp'&&!r.item.rsp)
  )&&(filter==='all'||filter===r.status||(filter==='unfarmable'&&r.net!==undefined&&r.net<0)||(filter==='sustainable'&&r.net!==undefined&&r.net>=0)||(filter==='unknown'&&r.net===undefined)));
  function value(row:typeof rows[number]){return sort==='net'?row.net:sort==='profit'?row.profit:sort==='active'?row.active:row.cost}
  visible.sort((a,b)=>sort==='name'?a.item.name.localeCompare(b.item.name):(value(b)??-Infinity)-(value(a)??-Infinity));
  const pages=Math.max(1,Math.ceil(visible.length/60));
  const shown=Math.min(page,pages-1);
  const displayed=visible.slice(shown*60,(shown+1)*60);
  return <div className="stack">
    <div className="metrics">{allItems?
      <><Metric label="Catalog items" value={rows.length}/><Metric label="Splicable" value={rows.filter(r=>r.item.spliceSource||r.item.recipe).length}/><Metric label="Recipes with ingredients" value={rows.filter(r=>r.item.recipe).length}/><Metric label="Items with seed evidence" value={rows.filter(r=>r.item.seedDrop==='documented'||r.item.seedDrop==='guide').length}/></>
      :['Complete','Partial','Missing','Skipped'].map(s=><Metric key={s} label={s} value={rows.filter(r=>r.status===s).length}/>)}</div>
    {editing&&<form className="panel stack" onSubmit={async e=>{
      e.preventDefault();
      if(await save({...state,targets:[...state.targets.filter(t=>t.itemId!==editing.itemId),editing]},'Collection target saved.'))setEditing(undefined)
    }}>
      <h2>Target · {state.items.find(i=>i.id===editing.itemId)?.name}</h2>
      <div className="form-grid"><label>Planted-world target<input type="number" min="0" required value={editing.farms} onChange={e=>setEditing({...editing,farms:e.target.valueAsNumber})}/></label>
      <label>Optional tree target<input type="number" min="0" value={editing.trees??''} onChange={e=>setEditing({...editing,trees:e.target.value===''?undefined:e.target.valueAsNumber})}/></label>
      <label className="inline"><input type="checkbox" checked={editing.skip} onChange={e=>setEditing({...editing,skip:e.target.checked})}/>Skip item</label></div>
      <div className="actions"><button className="btn primary">Save target</button><button type="button" className="btn" onClick={()=>setEditing(undefined)}>Cancel</button></div>
    </form>}
    <section className="panel stack">
      <h2>{allItems?'Items and eligibility':'Rare Seed Pack items'}</h2>
      <div className="form-grid"><label>Search items<input value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}}/></label>
      {allItems&&<label>Eligibility<select value={kind} onChange={e=>{setKind(e.target.value);setPage(0)}}><option value="all">All known entries</option><option value="non-rsp">Outside the Rare Seed Pack</option><option value="splice">Splicable</option><option value="recipe">Recipe ingredients available</option><option value="seed">Seed evidence</option><option value="farmable">Listed in farmability guide</option></select></label>}
      <label>Filter<select value={filter} onChange={e=>{setFilter(e.target.value);setPage(0)}}>{['all','Complete','Partial','Missing','Skipped','unfarmable','sustainable','unknown'].map(f=><option key={f} value={f}>{f==='all'?'All items':f==='unfarmable'?'Unfarmable with assigned loadouts':f==='sustainable'?'Sustainable with assigned loadouts':f==='unknown'?'Unknown sustainability':f}</option>)}</select></label>
      <label>Sort<select value={sort} onChange={e=>setSort(e.target.value)}><option value="name">Item name</option><option value="net">Net seeds</option><option value="profit">Net WL</option><option value="active">Active hours</option><option value="cost">Consumables WL</option></select></label></div>
      <p>{visible.length} of {rows.length} items. Sustainability uses assigned calibrated loadouts. {allItems&&'Seed-drop status stays unknown where evidence is unavailable.'}</p>
      <div className="table-wrap"><table><thead><tr><th>Item</th>{allItems&&<><th>Seed drop</th><th>Splicing</th></>}<th>Rarity</th><th>Worlds</th><th>Trees</th><th>To plant</th><th>Net seeds</th><th>Net WL</th><th>Active hours</th><th>Consumables WL</th><th>Status</th><th>Source</th><th>Target</th></tr></thead><tbody>
      {displayed.map(r=><tr key={r.item.id}><td><ItemName item={r.item}/>{allItems&&r.item.rsp&&<small>Rare Seed Pack</small>}</td>
        {allItems&&<><td>{r.item.seedDropSource?<a href={r.item.seedDropSource}>{r.item.seedDrop==='never'?'No drop':r.item.seedDrop==='guide'?'Guide evidence':'Documented drop'}</a>:'Unknown'}</td>
        <td>{r.item.recipe?<a href={r.item.recipeSource??r.item.spliceSource??r.item.source}>{r.item.recipe.map(id=>itemById.get(id)?.name??id).join(' + ')}</a>:r.item.spliceSource?<a href={r.item.spliceSource}>Listed · ingredients unknown</a>:'Unknown'}</td></>}
        <td>{fmt(r.item.rarity)}</td><td>{r.worlds} / {r.status==='No target'?'—':r.target.farms}</td><td>{fmt(r.planted)} / {fmt(r.target.trees)}</td><td>{fmt(r.target.trees===undefined?undefined:Math.max(0,r.target.trees-r.planted))}</td><td>{fmt(r.net)}</td><td>{fmt(r.profit)}</td><td>{fmt(r.active===undefined?undefined:r.active/3600)}</td><td>{fmt(r.cost)}</td><td><span className="pill">{r.status}</span></td><td>{r.item.source&&<a href={r.item.source}>Source</a>}</td><td><div className="actions"><button className="btn" onClick={()=>setEditing(r.target)}>{r.status==='No target'?'Set target':'Edit target'}</button><button className="btn" onClick={()=>openItem(r.item.id,'Simulator')}>Simulate</button>{r.item.recipe&&<button className="btn" onClick={()=>openItem(r.item.id,'Massing')}>Plan splice</button>}</div></td></tr>)}
      </tbody></table></div>
      {pages>1&&<div className="actions"><button className="btn" disabled={shown===0} onClick={()=>setPage(shown-1)}>Previous</button><span>Page {shown+1} of {pages}</span><button className="btn" disabled={shown+1===pages} onClick={()=>setPage(shown+1)}>Next</button></div>}
    </section>
  </div>
}

type Quote=State['quotes'][number];
export function Market({state,save,importCsv}:{state:State;save:Save;importCsv:(f?:File)=>void}){
  const [itemId,setItemId]=useState(state.items[0]?.id??'');
  const [kind,setKind]=useState<Quote['kind']>('seed');
  const [asset,setAsset]=useState('fuel');
  const [side,setSide]=useState<Quote['side']>('bid');
  const [offer,setOffer]=useState('');
  const [source,setSource]=useState('Manual');
  const [filter,setFilter]=useState('');
  const wl=parsePrice(offer);
  const prices=useMemo(()=>quoteIndex(state.quotes),[state.quotes]);
  const names=new Map(state.items.map(x=>[x.id,x]));
  const labels:Record<string,string>={fuel:'Fuel Pack',song:'Songpyeon',clover:'Lucky Clover',guild:'Guild Potion – Blocks'};
  const rows=[...state.quotes].filter(q=>(names.get(q.itemId)?.name??labels[q.itemId]??q.itemId).toLowerCase().includes(filter.toLowerCase())).sort((a,b)=>b.at.localeCompare(a.at));
  return <div className="stack">
    <form className="panel stack" onSubmit={async e=>{
      e.preventDefault();
      if(wl===undefined)return;
      if(await save({...state,quotes:[...state.quotes,{id:crypto.randomUUID(),itemId:kind==='seed'||kind==='block'?itemId:asset,kind,side,wl,at:new Date().toISOString(),source,confidence:'manual'}]},'Quote saved.'))setOffer('');
    }}><h2>Manual offer</h2>
      <div className="form-grid"><label>Asset class<select value={kind} onChange={e=>{const next=e.target.value as Quote['kind'];setKind(next);setAsset(next==='gear'?'':'fuel')}}><option>seed</option><option>block</option><option>consumable</option><option>gear</option></select></label>
      <label>Side<select value={side} onChange={e=>setSide(e.target.value as Quote['side'])}><option value="bid">Bid · trader buys</option><option value="ask">Ask · trader sells</option></select></label>
      <label>Offer<input required placeholder="200/WL or 5 WL each" value={offer} onChange={e=>setOffer(e.target.value)}/></label>
      <label>Source<input required value={source} onChange={e=>setSource(e.target.value)}/></label></div>
      {kind==='seed'||kind==='block'?<ItemPicker items={state.items} value={itemId} onChange={setItemId}/>:kind==='consumable'?<label>Consumable<select value={asset} onChange={e=>setAsset(e.target.value)}>{Object.entries(labels).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>:<label>Gear name or ID<input required value={asset} onChange={e=>setAsset(e.target.value)}/></label>}
      <div className="actions"><button className="btn primary" disabled={wl===undefined}>Save quote</button><p>{offer&&(wl===undefined?'Use an explicit WL, DL or BGL denomination.':String(wl)+' WL / unit')}</p></div>
    </form>
    <section className="panel stack"><h2>Quote history</h2>
      <div className="form-grid"><label>Search quote items<input value={filter} onChange={e=>setFilter(e.target.value)}/></label><label>Import quotes CSV<input type="file" accept=".csv" onChange={e=>{importCsv(e.target.files?.[0]);e.target.value=''}}/></label></div>
      <div className="actions"><button className="btn" onClick={()=>download('growtree-quotes.csv',csv(state.quotes.map(q=>({...q,offer:q.wl+' WL each'})),['itemId','kind','side','offer','at','source','samples','confidence']),'text/csv')}>Export quotes CSV</button></div>
      {rows.length?<div className="table-wrap"><table><thead><tr><th>Item</th><th>Kind</th><th>Side</th><th>WL / unit</th><th>Source</th><th>Time · Jakarta</th><th>Confidence</th><th>Status</th></tr></thead><tbody>{rows.map(q=><tr key={q.id}><td>{names.has(q.itemId)?<ItemName item={names.get(q.itemId)}/>:<span className="item"><Sprite/>{labels[q.itemId]??q.itemId}</span>}</td><td>{q.kind}</td><td>{q.side}</td><td>{q.wl}</td><td>{q.source}</td><td>{date(q.at)}</td><td>{q.confidence}{q.samples===undefined?'':' · '+q.samples}</td><td>{prices(q.itemId,q.kind,q.side)?.id!==q.id?'Historical':prices(q.itemId,q.kind,q.side)?.stale?'Stale':'Current'}</td></tr>)}</tbody></table></div>:<Empty>Saved quotes appear here. Automatic market feeds are unavailable.</Empty>}
    </section>
  </div>
}

function RecipeBranch({node,items}:{node:PlanNode;items:Map<string,State['items'][number]>}){
  return <details className="branch" open><summary><ItemName item={items.get(node.id)}/> {node.trees} trees · {node.fromStock} owned seeds · {node.toBuy} to buy</summary>{node.children.map((child,i)=><RecipeBranch key={i} node={child} items={items}/>)}</details>
}
export function Massing({state,initialItemId}:{state:State;initialItemId?:string}){
  const [itemId,setItem]=useState(initialItemId??state.items[0]?.id??'');
  const [amount,setAmount]=useState(100);
  const [output,setOutput]=useState<'seed'|'tree'>('tree');
  const [profileId,setProfile]=useState('');
  const [buy,setBuy]=useState('');
  const [useStock,setUseStock]=useState(true);
  const items=new Map(state.items.map(i=>[i.id,i]));
  const price=quoteIndex(state.quotes);
  const result=(()=>{
    try{
      const owned:Record<string,number>={};
      const recovery:Record<string,number>={};
      const profile=state.profiles.find(p=>p.id===profileId);
      if(useStock)for(const p of state.plots) owned[p.itemId]=(owned[p.itemId]??0)+p.seeds;
      if(profile) for(const item of state.items.filter(i=>!profile.calibrationItemId||i.id===profile.calibrationItemId)){
        const inputs={...profileInputs(profile,item.id),rarity:item.rarity,trees:1000,target:0,capacity:1000,loose:0,sell:0,keep:0,initialBreakLimit:undefined} as CycleInput;
        const r=project(inputs);
        if(r.recovered!==undefined)recovery[item.id]=r.recovered/1000;
      }
      const stop=new Set(buy.split(',').map(name=>name.trim().toLowerCase()).filter(Boolean));
      return {plan:planMass(state.items,itemId,amount,output,{owned,recovery,buy:new Set(state.items.filter(i=>stop.has(i.id.toLowerCase())||stop.has(i.name.toLowerCase())).map(i=>i.id)),ask:id=>price(id,'seed','ask')?.wl})};
    }catch(error){return {error:error instanceof Error?error.message:'Invalid plan'}}
  })();
  const p=result.plan;
  const direct=price(itemId,'seed','ask')?.wl;
  return <div className="stack"><section className="panel stack"><h2>Production target</h2><ItemPicker items={state.items} value={itemId} onChange={setItem}/>
    <div className="form-grid"><label>Quantity<input type="number" min="0" max="1000000" value={amount} onChange={e=>setAmount(Number(e.target.value))}/></label>
    <label>Deliverable<select value={output} onChange={e=>setOutput(e.target.value as 'seed'|'tree')}><option value="tree">Planted trees</option><option value="seed">Loose seeds</option></select></label>
    <label>Intermediate yield calibration<select value={profileId} onChange={e=>setProfile(e.target.value)}><option value="">None</option>{state.profiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
    <label>Buy these ingredients (comma-separated names or IDs)<input value={buy} onChange={e=>setBuy(e.target.value)}/></label>
    <label className="inline"><input type="checkbox" checked={useStock} onChange={e=>setUseStock(e.target.checked)}/>Allocate owned loose seeds</label></div>
    <p>Splicing produces planted trees. Loose-seed plans require a calibrated harvest and break yield. Saved item calibration applies to its matching item.</p></section>
    {result.error&&<div className="notice error">{result.error}</div>}
    {p&&<><div className="metrics"><Metric label="Ingredient purchase subtotal · WL" value={p.unpriced&&!p.expense?'Unknown':fmt(p.expense)} detail={p.unpriced+' required seeds without an ask'}/><Metric label="Direct seed purchase · WL" value={fmt(direct===undefined?undefined:amount*direct)}/><Metric label="Critical-path growth hours" value={fmt(p.seconds===undefined?undefined:p.seconds/3600)} detail="Parallel growth assumed"/></div>
    <section className="panel stack"><h2>Recipe tree</h2><RecipeBranch node={p.node} items={items}/>{p.warnings.map(w=><p key={w}>{w}</p>)}</section>
    <section className="panel stack"><h2>Inputs & steps</h2>{[...p.purchases].map(([id,n])=><div className="inline" key={'buy-'+id}>Buy {fmt(n)} seeds of <ItemName item={items.get(id)}/></div>)}{[...p.plantings].map(([id,n])=><div className="inline" key={'splice-'+id}>Splice {fmt(n)} <ItemName item={items.get(id)}/></div>)}</section></>}
  </div>
}

type Actual=State['logs'][number];
const fields=[['harvestBlocks','Harvested blocks'],['harvestSeeds','Direct harvested seeds'],['totalBreaks','Total blocks broken'],['breakSeeds','Seeds from breaks'],['recoveredBlocks','Blocks recovered from breaks'],['replanted','Replanted trees'],['fuel','Fuel Packs used'],['food','Lucky! units used']] as const;
export function Actuals({state,record}:{state:State;record:(entry:Actual,readyAt?:string)=>Promise<boolean>}){
  const [id,setId]=useState(state.plots[0]?.id??'');
  const [values,setValues]=useState({harvestBlocks:0,harvestSeeds:0,totalBreaks:0,breakSeeds:0,recoveredBlocks:0,replanted:0,fuel:0,food:0});
  const [error,setError]=useState('');
  const plot=state.plots.find(p=>p.id===id);
  const world=state.worlds.find(w=>w.id===plot?.worldId);
  const item=state.items.find(i=>i.id===plot?.itemId);
  function comparison(row:Actual){
    try{
      const snapshot=JSON.parse(row.snapshot);
      return typeof snapshot.projection?.recovered==='number'?fmt(row.harvestSeeds+row.breakSeeds-snapshot.projection.recovered):'Unknown';
    }catch{return 'Unknown'}
  }
  return <div className="stack">
    {plot&&world&&<form className="panel stack" onSubmit={async e=>{
      e.preventDefault();setError('');
      const at=new Date().toISOString();
      const profile=state.profiles.find(p=>p.id===plot.profileId);
      let projection;
      const inputs={...profileInputs(profile,plot.itemId),trees:plot.trees,target:plot.trees,capacity:world.capacity,rarity:item?.rarity} as CycleInput;
      if(profile)try{projection=project(inputs)}catch{setError('The assigned loadout is invalid. Correct it before logging this cycle.');return}
      await record({...values,id:crypto.randomUUID(),plotId:id,itemId:plot.itemId,worldName:world.name,at,snapshot:JSON.stringify({plot,world,profile,mechanicsVersion,inputs,projection,quotes:state.quotes.filter(q=>q.itemId===plot.itemId||q.kind==='consumable')})},values.replanted&&item?.growSeconds!==undefined?new Date(Date.parse(at)+item.growSeconds*1000).toISOString():undefined);
    }}>
      <h2>Log a completed cycle</h2>
      <label>Plot<select value={id} onChange={e=>setId(e.target.value)}>{state.plots.map(p=><option key={p.id} value={p.id}>{state.worlds.find(w=>w.id===p.worldId)?.name} · {state.items.find(i=>i.id===p.itemId)?.name}</option>)}</select></label>
      <p>{plot.trees} standing trees · {plot.seeds} loose seeds · {plot.blocks} loose blocks. Logging replaces the standing tree count with the replanted count and adjusts loose inventory.</p>
      <div className="form-grid">{fields.map(([key,label])=><label key={key}>{label}<input type="number" min="0" required value={values[key]} onChange={e=>setValues({...values,[key]:e.target.valueAsNumber})}/></label>)}</div>
      {error&&<div className="notice error">{error}</div>}<div><button className="btn primary">Record cycle</button></div>
    </form>}
    <section className="panel stack"><h2>Recorded actuals</h2>{state.logs.length?<div className="table-wrap"><table><thead><tr><th>Date · Jakarta</th><th>World</th><th>Item</th><th>Breaks</th><th>Seeds recovered</th><th>Replanted</th><th>Fuel / food</th><th>Seed variance</th><th>Snapshot</th></tr></thead><tbody>{[...state.logs].reverse().map(row=><tr key={row.id}><td>{date(row.at)}</td><td>{row.worldName}</td><td><ItemName item={state.items.find(i=>i.id===row.itemId)}/></td><td>{fmt(row.totalBreaks)}</td><td>{fmt(row.harvestSeeds+row.breakSeeds)}</td><td>{fmt(row.replanted)}</td><td>{row.fuel} / {row.food}</td><td>{comparison(row)}</td><td><button className="btn" onClick={()=>download('growtree-cycle-'+row.id+'.json',JSON.stringify(row,null,2))}>Export</button></td></tr>)}</tbody></table></div>:<Empty>{plot?'Recorded cycles will appear here.':'Register a farm plot before recording a cycle.'}</Empty>}</section>
  </div>
}
