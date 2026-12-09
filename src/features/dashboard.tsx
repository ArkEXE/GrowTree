'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import { catalogSchema, stateSchema } from '@/domain/model';
import { Overview } from './overview';
import type { ImportKind } from './settings';
import { useWorkspace } from './use-workspace';

const Farms = dynamic(() => import('./farms').then((module) => module.Farms));
const Simulator = dynamic(() => import('./simulator').then((module) => module.Simulator));
const Actuals = dynamic(() => import('./history').then((module) => module.Actuals));
const Collection = dynamic(() => import('./collection').then((module) => module.Collection));
const Market = dynamic(() => import('./market').then((module) => module.Market));
const Massing = dynamic(() => import('./massing').then((module) => module.Massing));
const Settings = dynamic(() => import('./settings').then((module) => module.Settings));

const tabs = [
  ['Overview', '◫', 'Portfolio overview', 'Inventory, readiness and current-cycle projections.'],
  ['Farms', '▤', 'Farm registry', 'Manage worlds, planted trees, and loose inventory.'],
  ['Collection', '◈', 'RSP collection', 'Track farm targets against the Rare Seed Pack membership list.'],
  ['Catalog', '▦', 'Farming item catalog', 'Find items by seed evidence, splice recipes, or farmability.'],
  [
    'Simulator',
    '◉',
    'Cycle simulator',
    'Evaluate seed recovery, break workload and the WL cost of equipment choices.',
  ],
  ['Massing', '⑂', 'Massing planner', 'Build a recipe plan from owned seeds and acquisition choices.'],
  ['Market', '⇄', 'Market quotes', 'Record dated bids and asks in World Locks per unit.'],
  ['History', '◷', 'Cycle history', 'Record actual results and preserve the inputs behind each cycle.'],
  ['Settings', '⚙', 'Data management', 'Import, export and back up this workspace.'],
] as const;
type Tab = (typeof tabs)[number][0];

export function Dashboard() {
  const { state, storage, message, setMessage, update, save, actual } = useWorkspace();
  const [tab, setTab] = useState<Tab>('Overview');
  const [plotId, setPlotId] = useState<string>();
  const [catalogItemId, setCatalogItemId] = useState<string>();
  const current = tabs.find((t) => t[0] === tab)!;
  function navigate(next: Tab, plot?: string, item?: string) {
    setPlotId(plot);
    setCatalogItemId(item);
    setTab(next);
    setMessage(undefined);
  }
  async function load(file: File | undefined, kind: ImportKind) {
    if (!file) return;
    try {
      const input = await file.text();
      if (kind === 'restore') {
        const backup = stateSchema.parse(JSON.parse(input));
        if (confirm('Replace this workspace with the selected backup?'))
          await update({ action: 'restore', state: backup }, 'Workspace restored.');
      } else if (kind === 'catalog') {
        const incoming = catalogSchema.parse(JSON.parse(input));
        const items = new Map(state.items.map((i) => [i.id, i]));
        for (const i of incoming) items.set(i.id, i);
        await save({ ...state, items: [...items.values()] }, 'Catalog updated.');
      } else {
        const { importFarms, importQuotes } = await import('@/storage/transfers');
        await save(
          kind === 'farms' ? importFarms(state, input) : importQuotes(state, input),
          'CSV imported.',
        );
      }
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : 'Invalid import.', error: true });
    }
  }
  return (
    <div className="shell">
      <aside className="rail">
        <div className="brand">
          <span className="mark" aria-hidden="true">
            ♧
          </span>
          GrowTree
        </div>
        <nav aria-label="Workspace">
          {tabs.map(([name, icon]) => (
            <button
              key={name}
              aria-current={tab === name ? 'page' : undefined}
              onClick={() => navigate(name)}
            >
              <span aria-hidden="true">{icon}</span>
              {name}
            </button>
          ))}
        </nav>
        <footer>
          Browser workspace
          <br />
          Asia/Jakarta · UTC+7
        </footer>
      </aside>
      <main className="main">
        <div className="topline">
          <span>GrowTree / {tab}</span>
          <span className="local" data-storage={storage.status}>
            {storage.status === 'ready'
              ? 'Saved in this browser'
              : storage.status === 'loading'
                ? 'Opening browser workspace'
                : 'Browser storage unavailable'}
          </span>
        </div>
        <header className="section-head">
          <div>
            <h1>{current[2]}</h1>
            <p>{current[3]}</p>
          </div>
          {tab === 'Overview' && (
            <button className="btn primary" onClick={() => navigate('Farms')}>
              Manage farms →
            </button>
          )}
        </header>
        {message && (
          <div
            role={message.error ? 'alert' : 'status'}
            className={'notice' + (message.error ? ' error' : '')}
          >
            {message.text}
          </div>
        )}
        {storage.status === 'error' && (
          <p className="notice error" role="alert">
            {storage.message} Allow site data and reload to enable saving.
          </p>
        )}
        {tab === 'Overview' && (
          <Overview
            state={state}
            openSimulator={(id) => navigate('Simulator', id)}
            openHistory={() => navigate('History')}
          />
        )}
        {tab === 'Farms' && <Farms state={state} save={save} openCycle={(id) => navigate('Simulator', id)} />}
        {(tab === 'Collection' || tab === 'Catalog') && (
          <Collection
            key={tab}
            allItems={tab === 'Catalog'}
            state={state}
            save={save}
            openItem={(id, dest) => navigate(dest, undefined, id)}
          />
        )}
        {tab === 'Simulator' && (
          <Simulator state={state} save={save} plotId={plotId} initialItemId={catalogItemId} />
        )}
        {tab === 'Market' && <Market state={state} save={save} importCsv={(f) => load(f, 'quotes')} />}
        {tab === 'Massing' && <Massing state={state} initialItemId={catalogItemId} />}
        {tab === 'History' && <Actuals state={state} record={actual} />}
        {tab === 'Settings' && (
          <Settings state={state} storageReady={storage.status === 'ready'} load={load} />
        )}
      </main>
    </div>
  );
}
