'use client';

import { useState } from 'react';
import { project, type CycleInput } from '@/domain/cycle';
import { planMass, type CollectionMassingTarget, type PlanNode } from '@/domain/massing';
import { profileInputs, type State } from '@/domain/model';
import { quoteIndex } from '@/domain/prices';
import { fmt, ItemName, ItemPicker, Metric } from '@/shared/ui';

function RecipeBranch({ node, items }: { node: PlanNode; items: Map<string, State['items'][number]> }) {
  return (
    <details className="branch" open>
      <summary>
        <ItemName item={items.get(node.id)} /> {node.trees} trees · {node.fromStock} owned seeds ·{' '}
        {node.toBuy} to buy
      </summary>
      {node.children.map((child, i) => (
        <RecipeBranch key={i} node={child} items={items} />
      ))}
    </details>
  );
}
export function Massing({
  state,
  initialItemId,
  collectionTarget,
}: {
  state: State;
  initialItemId?: string;
  collectionTarget?: CollectionMassingTarget;
}) {
  const [itemId, setItem] = useState(initialItemId ?? state.items[0]?.id ?? '');
  const [amount, setAmount] = useState(collectionTarget?.trees ?? 100);
  const [output, setOutput] = useState<'seed' | 'tree'>('tree');
  const [profileId, setProfile] = useState('');
  const [buy, setBuy] = useState('');
  const [useStock, setUseStock] = useState(true);
  const items = new Map(state.items.map((i) => [i.id, i]));
  const price = quoteIndex(state.quotes);
  const result = (() => {
    try {
      const owned: Record<string, number> = {};
      const recovery: Record<string, number> = {};
      const profile = state.profiles.find((p) => p.id === profileId);
      if (useStock) for (const p of state.plots) owned[p.itemId] = (owned[p.itemId] ?? 0) + p.seeds;
      if (profile)
        for (const item of state.items.filter(
          (i) => !profile.calibrationItemId || i.id === profile.calibrationItemId,
        )) {
          const inputs = {
            ...profileInputs(profile, item.id),
            rarity: item.rarity,
            trees: 1000,
            target: 0,
            capacity: 1000,
            loose: 0,
            sell: 0,
            keep: 0,
            initialBreakLimit: undefined,
          } as CycleInput;
          const r = project(inputs);
          if (r.recovered !== undefined) recovery[item.id] = r.recovered / 1000;
        }
      const stop = new Set(
        buy
          .split(',')
          .map((name) => name.trim().toLowerCase())
          .filter(Boolean),
      );
      return {
        plan: planMass(state.items, itemId, amount, output, {
          owned,
          reservation: collectionTarget,
          recovery,
          buy: new Set(
            state.items
              .filter((i) => stop.has(i.id.toLowerCase()) || stop.has(i.name.toLowerCase()))
              .map((i) => i.id),
          ),
          ask: (id) => price(id, 'seed', 'ask')?.wl,
        }),
      };
    } catch (error) {
      return { error: error instanceof Error ? error.message : 'Invalid plan' };
    }
  })();
  const p = result.plan;
  const direct = price(itemId, 'seed', 'ask')?.wl;
  return (
    <div className="stack">
      <section className="panel stack">
        <h2>Production target</h2>
        {!!collectionTarget?.reservedSeeds && (
          <p>
            This plan sets aside {fmt(collectionTarget.reservedSeeds)} loose{' '}
            {items.get(collectionTarget.itemId)?.name ?? collectionTarget.itemId} seeds for your Collection
            target.
          </p>
        )}
        <ItemPicker items={state.items} value={itemId} onChange={setItem} />
        <div className="form-grid">
          <label>
            Quantity
            <input
              type="number"
              min="0"
              max="1000000"
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
            />
          </label>
          <label>
            Deliverable
            <select value={output} onChange={(e) => setOutput(e.target.value as 'seed' | 'tree')}>
              <option value="tree">Planted trees</option>
              <option value="seed">Loose seeds</option>
            </select>
          </label>
          <label>
            Intermediate yield calibration
            <select value={profileId} onChange={(e) => setProfile(e.target.value)}>
              <option value="">None</option>
              {state.profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Buy these ingredients (comma-separated names or IDs)
            <input value={buy} onChange={(e) => setBuy(e.target.value)} />
          </label>
          <label className="inline">
            <input type="checkbox" checked={useStock} onChange={(e) => setUseStock(e.target.checked)} />
            Allocate owned loose seeds
          </label>
        </div>
        <p>
          Splicing produces planted trees. Loose-seed plans require a calibrated harvest and break yield.
          Saved item calibration applies to its matching item.
        </p>
      </section>
      {result.error && <div className="notice error">{result.error}</div>}
      {p && (
        <>
          <div className="metrics">
            <Metric
              label="Ingredient purchase subtotal · WL"
              value={p.unpriced && !p.expense ? 'Unknown' : fmt(p.expense)}
              detail={p.unpriced + ' required seeds without an ask'}
            />
            <Metric
              label="Direct seed purchase · WL"
              value={fmt(direct === undefined ? undefined : amount * direct)}
            />
            <Metric
              label="Critical-path growth hours"
              value={fmt(p.seconds === undefined ? undefined : p.seconds / 3600)}
              detail="Parallel growth assumed"
            />
          </div>
          <section className="panel stack">
            <h2>Recipe tree</h2>
            <RecipeBranch node={p.node} items={items} />
            {p.warnings.map((w) => (
              <p key={w}>{w}</p>
            ))}
          </section>
          <section className="panel stack">
            <h2>Inputs & steps</h2>
            {[...p.purchases].map(([id, n]) => (
              <div className="inline" key={'buy-' + id}>
                Buy {fmt(n)} seeds of <ItemName item={items.get(id)} />
              </div>
            ))}
            {[...p.plantings].map(([id, n]) => (
              <div className="inline" key={'splice-' + id}>
                Splice {fmt(n)} <ItemName item={items.get(id)} />
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
