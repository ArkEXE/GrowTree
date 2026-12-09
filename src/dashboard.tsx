'use client';
import { useEffect,useMemo,useRef,useState } from 'react';
import { catalogSchema,initialState,stateSchema,type State } from './model';
import { readWorkspace,saveWorkspace,WorkspaceConflict,type WorkspaceEdit } from './browser-store';
import { valuePortfolio } from './prices';
import { Farms } from './farms';
import { Simulator } from './simulator';
import { Actuals,Collection,Market,Massing } from './workspaces';
import { date,download,Empty,fmt,ItemName,Metric } from './ui';
import { exportFarms,importFarms,importQuotes } from './transfers';
import { farmProjections } from './portfolio';

const tabs=[['Overview','◫','Portfolio overview','Inventory, readiness and current-cycle projections.'],['Farms','▤','Farm registry','Manage worlds, planted trees, and loose inventory.'],['Collection','◈','RSP collection','Track farm targets against the Rare Seed Pack membership list.'],['Catalog','▦','Farming item catalog','Find items by seed evidence, splice recipes, or farmability.'],['Simulator','◉','Cycle simulator','Evaluate seed recovery, break workload and the WL cost of equipment choices.'],['Massing','⑂','Massing planner','Build a recipe plan from owned seeds and acquisition choices.'],['Market','⇄','Market quotes','Record dated bids and asks in World Locks per unit.'],['History','◷','Cycle history','Record actual results and preserve the inputs behind each cycle.'],['Settings','⚙','Data management','Import, export and back up this workspace.']] as const;
type Tab=typeof tabs[number][0];
type Actual=State['logs'][number];
export function Dashboard(){
  const [state,setState]=useState(initialState);
  const [storage,setStorage]=useState<{status:'loading'|'ready'|'error';message?:string}>({status:'loading'});
  const [tab,setTab]=useState<Tab>('Overview');
  const [plotId,setPlotId]=useState<string>();
  const [catalogItemId,setCatalogItemId]=useState<string>();
  const [message,setMessage]=useState<{text:string;error?:boolean}>();
  const pending=useRef(false);
  useEffect(()=>{
    let cancelled=false;
    void readWorkspace().then(saved=>{
      if(cancelled)return;
      setState(saved);
      setStorage({status:'ready'});
    },error=>{
      if(cancelled)return;
      setStorage({status:'error',message:error instanceof Error?error.message:'Browser storage could not be opened.'});
    });
    return ()=>{cancelled=true};
  },[]);
  const current=tabs.find(t=>t[0]===tab)!;
  const projections=useMemo(()=>farmProjections(state),[state]);
  const valuation=useMemo(()=>valuePortfolio(state),[state]);
  const targets=new Map(state.targets.map(t=>[t.itemId,t]));
  const counts=new Map<string,Set<string>>();
  const planted=new Map<string,number>();
  for(const p of state.plots) if(p.trees>0){
    const worlds=counts.get(p.itemId)??new Set<string>();
    worlds.add(p.worldId);counts.set(p.itemId,worlds);
    planted.set(p.itemId,(planted.get(p.itemId)??0)+p.trees);
  }
  const eligible=state.items.filter(i=>i.rsp&&!targets.get(i.id)?.skip);
  const completed=eligible.filter(i=>(counts.get(i.id)?.size??0)>=(targets.get(i.id)?.farms??2)&&(planted.get(i.id)??0)>=(targets.get(i.id)?.trees??0)).length;
  const schedule=state.plots.filter(p=>p.trees>0&&p.readyAt).sort((a,b)=>(a.readyAt??'').localeCompare(b.readyAt??'')).slice(0,8);
  function navigate(next:Tab,plot?:string,item?:string){setPlotId(plot);setCatalogItemId(item);setTab(next);setMessage(undefined)}
  async function update(operation:WorkspaceEdit,success:string){
    if(storage.status!=='ready'){
      setMessage({text:'GrowTree needs browser storage to save changes.',error:true});
      return false;
    }
    if(pending.current) return false;
    pending.current=true;
    try{
      const next=await saveWorkspace(state.revision,operation);
      setState(next);setMessage({text:success});return true;
    }catch(error){
      if(error instanceof WorkspaceConflict)setState(error.current);
      setMessage({text:error instanceof Error?error.message:'Unable to save workspace in this browser.',error:true});
      return false;
    }
    finally{pending.current=false}
  }
  const save=(next:State,success:string)=>update({action:'save',state:next},success);
  const actual=(entry:Actual,readyAt?:string)=>update({action:'actual',actual:entry,readyAt},'Cycle logged and inventory updated.');
  async function load(file:File|undefined,kind:'restore'|'catalog'|'farms'|'quotes'){
    if(!file)return;
    try{
      const input=await file.text();
      if(kind==='restore'){
        const backup=stateSchema.parse(JSON.parse(input));
        if(confirm('Replace this workspace with the selected backup?'))await update({action:'restore',state:backup},'Workspace restored.');
      }else if(kind==='catalog'){
        const incoming=catalogSchema.parse(JSON.parse(input));
        const items=new Map(state.items.map(i=>[i.id,i]));
        for(const i of incoming) items.set(i.id,i);
        await save({...state,items:[...items.values()]},'Catalog updated.');
      }else await save(kind==='farms'?importFarms(state,input):importQuotes(state,input),'CSV imported.');
    }catch(error){setMessage({text:error instanceof Error?error.message:'Invalid import.',error:true})}
  }
  const projectedNet=projections.flatMap(p=>p.result?.net===undefined?[]:[p.result.net]);
  const projectedProfit=projections.flatMap(p=>p.result?.profit===undefined?[]:[p.result.profit]);
  const subtotal=projectedProfit.length?projectedProfit.reduce((a,b)=>a+b,0):undefined;
  return <div className="shell">
    <aside className="rail">
      <div className="brand"><span className="mark" aria-hidden="true">♧</span>GrowTree</div>
      <nav aria-label="Workspace">{tabs.map(([name,icon])=><button key={name} aria-current={tab===name?'page':undefined} onClick={()=>navigate(name)}><span aria-hidden="true">{icon}</span>{name}</button>)}</nav>
      <footer>Browser workspace<br/>Asia/Jakarta · UTC+7</footer>
    </aside>
    <main className="main">
      <div className="topline"><span>GrowTree / {tab}</span><span className="local" data-storage={storage.status}>{storage.status==='ready'?'Saved in this browser':storage.status==='loading'?'Opening browser workspace':'Browser storage unavailable'}</span></div>
      <header className="section-head"><div><h1>{current[2]}</h1><p>{current[3]}</p></div>{tab==='Overview'&&<button className="btn primary" onClick={()=>navigate('Farms')}>Manage farms →</button>}</header>
      {message&&<div role={message.error?'alert':'status'} className={'notice'+(message.error?' error':'')}>{message.text}</div>}
      {storage.status==='error'&&<p className="notice error" role="alert">{storage.message} Allow site data and reload to enable saving.</p>}
      {tab==='Overview'&&<div className="stack">
        <div className="metrics">
          <Metric label="Worlds" value={fmt(state.worlds.length)} detail={state.plots.length+' plots · '+counts.size+' planted items'}/>
          <Metric label="Planted trees" value={fmt(state.plots.reduce((n,p)=>n+p.trees,0))} detail="Standing trees valued as seed-equivalent"/>
          <Metric label="RSP targets complete" value={completed+' / '+eligible.length} detail="Two planted worlds by default"/>
          <Metric label="Liquidation subtotal · WL" value={fmt(valuation.liquid)} detail={valuation.liquidUnits+' / '+valuation.units+' units with bids'}/>
          <Metric label="Replacement subtotal · WL" value={fmt(valuation.replacement)} detail={valuation.replacementUnits+' / '+valuation.units+' units with asks'}/>
          <Metric label="Projected net seeds" value={fmt(projectedNet.length?projectedNet.reduce((a,b)=>a+b,0):undefined)} detail={projectedNet.length+' / '+state.plots.length+' plots calibrated'}/>
          <Metric label="Projected net · WL / cycle" value={fmt(subtotal)} detail={projectedProfit.length+' / '+state.plots.length+' plots priced'+(subtotal===undefined?'':' · '+fmt(subtotal/100)+' DL · '+fmt(subtotal/10000)+' BGL')}/>
        </div>
        {!!valuation.staleUnits&&<p>{valuation.staleUnits} inventory units have a quote older than 7 days.</p>}
        <div className="split">
          <section className="panel stack"><h2>Harvest schedule</h2>
            {schedule.length?<div className="table-wrap"><table><thead><tr><th>World</th><th>Item</th><th>Ready · Jakarta</th></tr></thead><tbody>{schedule.map(p=><tr key={p.id}><td>{state.worlds.find(w=>w.id===p.worldId)?.name}</td><td><ItemName item={state.items.find(i=>i.id===p.itemId)}/></td><td>{date(p.readyAt)}</td></tr>)}</tbody></table></div>:<Empty>Plots with a ready time appear here.</Empty>}
          </section>
          <section className="panel stack"><h2>Seed recovery & profit</h2>
            {projections.length?<div className="table-wrap"><table><thead><tr><th>World / Item</th><th>Net seeds</th><th>Buyback WL</th><th>Net WL</th><th>WL/day</th></tr></thead><tbody>{[...projections].sort((a,b)=>(b.result?.profit??-Infinity)-(a.result?.profit??-Infinity)).map(p=><tr key={p.plot.id}><td><button className="btn" onClick={()=>navigate('Simulator',p.plot.id)}>{p.world?.name}</button><ItemName item={p.item}/></td><td>{fmt(p.result?.net)}</td><td>{fmt(p.result?.replacement)}</td><td>{fmt(p.result?.profit)}</td><td>{fmt(p.result?.day)}</td></tr>)}</tbody></table></div>:<Empty>Add a farm plot and attach a calibrated loadout to project its next cycle.</Empty>}
          </section>
        </div>
        <section className="panel stack"><h2>Cycle records</h2><p>{state.logs.length} recorded cycles. Inventory changes are reflected in current holdings. Realized sale proceeds are not recorded.</p><div className="actions"><button className="btn" onClick={()=>navigate('History')}>Open cycle history</button><button className="btn" onClick={()=>navigate('Simulator')}>Open simulator</button></div></section>
      </div>}
      {tab==='Farms'&&<Farms state={state} save={save} openCycle={id=>navigate('Simulator',id)}/>}
      {(tab==='Collection'||tab==='Catalog')&&<Collection key={tab} allItems={tab==='Catalog'} state={state} save={save} projections={projections} openItem={(id,dest)=>navigate(dest,undefined,id)}/>}
      {tab==='Simulator'&&<Simulator state={state} save={save} plotId={plotId} initialItemId={catalogItemId}/>}
      {tab==='Market'&&<Market state={state} save={save} importCsv={f=>load(f,'quotes')}/>}
      {tab==='Massing'&&<Massing state={state} initialItemId={catalogItemId}/>}
      {tab==='History'&&<Actuals state={state} record={actual}/>}
      {tab==='Settings'&&<section className="panel stack">
        <h2>Backups & transfers</h2>
        <p>GrowTree saves this workspace to your browser profile on this site. Export a JSON backup before clearing site data or moving to another browser or device.</p>
        <div className="actions">
          <button className="btn primary" disabled={storage.status!=='ready'} onClick={()=>download('growtree-backup.json',JSON.stringify(state,null,2))}>Export full backup</button>
          <button className="btn" onClick={()=>download('growtree-farms.csv',exportFarms(state),'text/csv')}>Export farms CSV</button>
          <button className="btn" onClick={()=>download('growtree-catalog.json',JSON.stringify(state.items,null,2))}>Export catalog</button>
        </div>
        <div className="form-grid">
          {([['Restore workspace backup','restore'],['Import farm CSV','farms'],['Merge versioned catalog JSON','catalog']] as const).map(([label,kind])=><label key={kind}>{label}<input type="file" accept={kind==='farms'?'.csv':'.json'} onChange={e=>{void load(e.target.files?.[0],kind);e.target.value=''}}/></label>)}
        </div>
        <p>Restore accepts backups from both the browser and the previous SQLite app. Use the exported CSV headers for bulk registration. Catalog imports merge by stable record ID.</p>
      </section>}
    </main>
  </div>
}
