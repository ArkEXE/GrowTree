'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import type { CollectionMassingTarget } from '@/domain/massing';
import { catalogSchema, stateSchema } from '@/domain/model';
import { EquipmentIcon, type EquipmentId } from '@/shared/equipment-icon';
import { Overview } from '../screens/overview';
import type { ImportKind } from '../screens/settings';
import { useWorkspace } from './use-workspace';

const Farms = dynamic(() => import('../screens/farms').then((module) => module.Farms));
const Simulator = dynamic(() => import('../simulator/simulator').then((module) => module.Simulator));
const Actuals = dynamic(() => import('../screens/history').then((module) => module.Actuals));
const Collection = dynamic(() => import('../screens/collection').then((module) => module.Collection));
const Market = dynamic(() => import('../screens/market').then((module) => module.Market));
const Massing = dynamic(() => import('../screens/massing').then((module) => module.Massing));
const Settings = dynamic(() => import('../screens/settings').then((module) => module.Settings));

const tabs = {
  Overview: ['Farm overview', 'farmer'],
  Farms: ['Farm registry', 'harvester'],
  Collection: ['RSP collection', 'clover'],
  Catalog: ['Item catalog', 'builder'],
  Simulator: ['Cycle simulator', 'rayman'],
  Massing: ['Massing planner', 'dcs'],
  Market: ['Market quotes', 'ances'],
  History: ['Cycle history', 'pickaxe'],
  Settings: ['Workspace data', 'fuel'],
} as const satisfies Record<string, readonly [string, EquipmentId]>;
type Tab = keyof typeof tabs;
const tabNames = Object.keys(tabs) as Tab[];

export function Dashboard() {
  const { state, storage, message, setMessage, update, save, actual } = useWorkspace();
  const [tab, setTab] = useState<Tab>('Overview');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [plotIds, setPlotIds] = useState<string[]>([]);
  const [catalogItemId, setCatalogItemId] = useState<string>();
  const [collectionTarget, setCollectionTarget] = useState<CollectionMassingTarget>();
  function navigate(next: Tab, plot?: string | string[], item?: string, target?: CollectionMassingTarget) {
    setPlotIds(typeof plot === 'string' ? [plot] : (plot ?? []));
    setCatalogItemId(item);
    setCollectionTarget(target);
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
    <div className="shell" data-sidebar={sidebarOpen ? 'open' : 'closed'}>
      <aside className="rail">
        <div className="rail-clip" id="workspace-sidebar" inert={!sidebarOpen}>
          <div className="rail-content">
            <div className="brand">
              <span className="mark" aria-hidden="true">
                <EquipmentIcon id="clover" decorative />
              </span>
              GrowTree
            </div>
            <nav aria-label="Workspace">
              {tabNames.map((name) => (
                <button
                  key={name}
                  aria-current={tab === name ? 'page' : undefined}
                  onClick={() => navigate(name)}
                >
                  <EquipmentIcon id={tabs[name][1]} decorative />
                  {name}
                </button>
              ))}
            </nav>
            <footer>Asia/Jakarta · UTC+7</footer>
          </div>
        </div>
        <button
          className="rail-toggle"
          type="button"
          aria-controls="workspace-sidebar"
          aria-expanded={sidebarOpen}
          aria-label={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
          onClick={() => setSidebarOpen((open) => !open)}
        >
          <span aria-hidden="true" />
        </button>
      </aside>
      <main className="main">
        <header className="workspace-header">
          <div className="local" data-storage={storage.status} role="status">
            {storage.status === 'ready'
              ? 'Saved locally'
              : storage.status === 'loading'
                ? 'Opening workspace'
                : 'Storage unavailable'}
          </div>
          <div className="section-head">
            <h1>{tabs[tab][0]}</h1>
            {tab === 'Overview' && (
              <button className="btn primary" onClick={() => navigate('Farms')}>
                Manage farms
              </button>
            )}
          </div>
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
            openHistory={(id) => navigate('History', id)}
          />
        )}
        {tab === 'Farms' && (
          <Farms
            state={state}
            save={save}
            openCycle={(id) => navigate('Simulator', id)}
            openSession={(ids) => navigate('Simulator', ids)}
            logCycle={(id) => navigate('History', id)}
          />
        )}
        {(tab === 'Collection' || tab === 'Catalog') && (
          <Collection
            key={tab}
            allItems={tab === 'Catalog'}
            state={state}
            save={save}
            openItem={(id, dest) => navigate(dest, undefined, id)}
            openShortfall={(target) => navigate('Massing', undefined, target.itemId, target)}
          />
        )}
        {tab === 'Simulator' && (
          <Simulator state={state} save={save} initialPlotIds={plotIds} initialItemId={catalogItemId} />
        )}
        {tab === 'Market' && <Market state={state} save={save} importCsv={(f) => load(f, 'quotes')} />}
        {tab === 'Massing' && (
          <Massing state={state} initialItemId={catalogItemId} collectionTarget={collectionTarget} />
        )}
        {tab === 'History' && <Actuals state={state} record={actual} initialPlotId={plotIds[0]} />}
        {tab === 'Settings' && (
          <Settings state={state} storageReady={storage.status === 'ready'} load={load} />
        )}
      </main>
    </div>
  );
}
