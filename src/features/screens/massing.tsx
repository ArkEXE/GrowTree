'use client';

import { useMemo, useState } from 'react';
import { communityRoutes } from '@/data/community-massing';
import { project, type CycleInput } from '@/domain/cycle';
import {
  massingCost,
  planMass,
  recipeTree,
  type CollectionMassingTarget,
  type RecipeNode,
} from '@/domain/massing';
import { profileInputs, type State } from '@/domain/model';
import { quoteIndex } from '@/domain/prices';
import { fmt, ItemName, ItemPicker, Metric, Sprite } from '@/shared/ui';
import { RecipeViewport } from './recipe-viewport';

type Catalog = Map<string, State['items'][number]>;

function leafCount(node: RecipeNode, buy: ReadonlySet<string>, full: boolean): number {
  if (!node.children.length || (!full && buy.has(node.id))) return 1;
  return node.children.reduce((count, child) => count + leafCount(child, buy, full), 0);
}

function RecipeBranch({
  node,
  items,
  buy,
  full,
  root = false,
  split = false,
  upward = false,
}: {
  node: RecipeNode;
  items: Catalog;
  buy: ReadonlySet<string>;
  full: boolean;
  root?: boolean;
  split?: boolean;
  upward?: boolean;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const item = items.get(node.id);
  const plan = node.plan;
  const shortcut = buy.has(node.id);
  const kind = root
    ? 'target'
    : shortcut
      ? 'buy'
      : item?.farmabilitySource
        ? 'farm'
        : item?.recipe
          ? 'splice'
          : 'basic';
  const action = {
    target: 'Target',
    buy: 'Buy shortcut',
    farm: 'Farmable',
    splice: 'Splice recipe',
    basic: 'Base input',
  }[kind];
  const expandable = node.children.length > 0 && (full || !shortcut);
  const details = [
    plan?.trees ? fmt(plan.trees) + ' trees' : '',
    plan?.fromStock ? fmt(plan.fromStock) + ' owned' : '',
    plan?.toBuy ? fmt(plan.toBuy) + (shortcut ? ' to buy' : ' assumed buy') : '',
  ]
    .filter(Boolean)
    .join(' · ');
  function ingredients(children: RecipeNode[], above: boolean) {
    return (
      <ul className={above ? 'recipe-children recipe-up' : 'recipe-children'}>
        {children.map((child, i) => (
          <RecipeBranch
            key={child.id + '-' + i}
            node={child}
            items={items}
            buy={buy}
            full={full}
            upward={above}
          />
        ))}
      </ul>
    );
  }
  return (
    <li className="recipe-branch">
      <div className={`recipe-node recipe-${kind}`}>
        <Sprite item={item} decorative />
        <strong>{item?.name ?? node.id}</strong>
        <small>{node.issue ?? action}</small>
        {details && <small>{details}</small>}
        {expandable && (
          <button
            type="button"
            aria-expanded={!collapsed}
            aria-label={`${collapsed ? 'Expand' : 'Collapse'} ${item?.name ?? node.id} ingredients`}
            onClick={() => setCollapsed(!collapsed)}
          >
            {collapsed ? 'Expand' : 'Collapse'}
          </button>
        )}
      </div>
      {expandable &&
        !collapsed &&
        (split ? (
          <>
            {ingredients(node.children.slice(0, 1), true)}
            {ingredients(node.children.slice(1), false)}
          </>
        ) : (
          ingredients(node.children, upward)
        ))}
    </li>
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
  const [buyOverride, setBuyOverride] = useState<string>();
  const [useStock, setUseStock] = useState(true);
  const [full, setFull] = useState(false);
  const items = useMemo(() => new Map(state.items.map((i) => [i.id, i])), [state.items]);
  const name = items.get(itemId)?.name ?? '';
  const selected = items.get(itemId);
  const recipeSource = selected?.recipeSource ?? selected?.spliceSource;
  const route = Object.hasOwn(communityRoutes, name)
    ? communityRoutes[name as keyof typeof communityRoutes]
    : undefined;
  const suggestedBuy = route?.buy.join(', ') ?? '';
  const buy = buyOverride ?? suggestedBuy;
  const price = useMemo(() => quoteIndex(state.quotes), [state.quotes]);
  const shortcuts = useMemo(() => {
    const names = new Set(buy.split(',').map((value) => value.trim().toLowerCase()));
    return new Set(
      state.items
        .filter((item) => names.has(item.id.toLowerCase()) || names.has(item.name.toLowerCase()))
        .map((item) => item.id),
    );
  }, [buy, state.items]);
  const result = useMemo(() => {
    try {
      const owned: Record<string, number> = {};
      const recovery: Record<string, number> = {};
      const profile = state.profiles.find((p) => p.id === profileId);
      const projectBatch = (item: State['items'][number], trees: number) => {
        const inputs = profileInputs(profile, item.id);
        return project({
          ...inputs,
          fuelAsk: inputs?.fuelAsk ?? price('fuel', 'consumable', 'ask')?.wl,
          foodAsk:
            inputs?.foodAsk ??
            (typeof inputs?.food === 'string' ? price(inputs.food, 'consumable', 'ask')?.wl : undefined),
          rarity: item.rarity,
          trees,
          target: 0,
          capacity: trees,
          loose: 0,
          sell: 0,
          keep: 0,
          initialBreakLimit: undefined,
        } as CycleInput);
      };
      if (useStock) for (const p of state.plots) owned[p.itemId] = (owned[p.itemId] ?? 0) + p.seeds;
      if (profile)
        for (const item of state.items.filter(
          (i) => !profile.calibrationItemId || i.id === profile.calibrationItemId,
        )) {
          const r = projectBatch(item, 1000);
          if (r.recovered !== undefined) recovery[item.id] = r.recovered / 1000;
        }
      const plan = planMass(state.items, itemId, amount, output, {
        owned,
        reservation: collectionTarget,
        recovery,
        buy: shortcuts,
        ask: (id) => price(id, 'seed', 'ask')?.wl,
      });
      const workload = new Map<string, ReturnType<typeof project>>();
      let stalePrice = [...plan.purchases.keys()].some((id) => price(id, 'seed', 'ask')?.stale);
      for (const [id, batch] of plan.seedBatches) {
        const item = items.get(id);
        if (!item || batch.trees > 1_000_000) continue;
        const work = projectBatch(item, batch.trees);
        workload.set(id, work);
        const inputs = profileInputs(profile, id);
        stalePrice ||= Boolean(
          (work.fuelUsed && inputs?.fuelAsk == null && price('fuel', 'consumable', 'ask')?.stale) ||
          (work.food &&
            inputs?.foodAsk == null &&
            typeof inputs?.food === 'string' &&
            price(inputs.food, 'consumable', 'ask')?.stale),
        );
      }
      const cost = massingCost(
        plan,
        [...plan.seedBatches.keys()].map((id) => workload.get(id)?.consumables),
      );
      return { plan, workload, cost, stalePrice };
    } catch (error) {
      return { error: error instanceof Error ? error.message : 'Invalid plan' };
    }
  }, [
    state.items,
    state.plots,
    state.profiles,
    items,
    itemId,
    amount,
    output,
    collectionTarget,
    price,
    profileId,
    shortcuts,
    useStock,
  ]);
  const p = result.plan;
  const tree = useMemo(() => recipeTree(items, itemId, p?.node), [items, itemId, p?.node]);
  const split = tree.children.length === 2 && leafCount(tree, shortcuts, full) > 18;
  const direct = price(itemId, 'seed', 'ask');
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
        <ItemPicker
          items={state.items}
          value={itemId}
          onChange={(id) => {
            setItem(id);
            setBuyOverride(undefined);
          }}
        />
        {route && (
          <div className="stack">
            <h3>Community route</h3>
            <p>
              {route.note} <a href={route.source}>Player discussion</a>
            </p>
            <p>Seeds to buy · {route.buy.join(', ')}</p>
          </div>
        )}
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
            <input value={buy} onChange={(e) => setBuyOverride(e.target.value)} />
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
      {itemId && (
        <section className="panel stack">
          <h2>Recipe tree</h2>
          {selected?.spliceSource && !selected.recipe && <p>Splicing is listed. Ingredients are unknown.</p>}
          {recipeSource && <a href={recipeSource}>Recipe source</a>}
          <div className="recipe-legend">
            <span className="recipe-farm">Farmable</span>
            <span className="recipe-splice">Splice recipe</span>
            <span className="recipe-buy">Buy shortcut</span>
            <span className="recipe-basic">Base input</span>
          </div>
          {route && (
            <div className="inline">
              <button
                type="button"
                className="btn"
                aria-pressed={buy === suggestedBuy}
                onClick={() => setBuyOverride(undefined)}
              >
                Community shortcuts
              </button>
              <button
                type="button"
                className="btn"
                aria-pressed={buy === ''}
                onClick={() => setBuyOverride('')}
              >
                Start from basics
              </button>
            </div>
          )}
          <label className="inline">
            <input type="checkbox" checked={full} onChange={(e) => setFull(e.target.checked)} />
            Show ingredients behind buy shortcuts
          </label>
          <RecipeViewport
            key={itemId}
            focusOnOpen={itemId === initialItemId && !collectionTarget}
            split={split}
          >
            <RecipeBranch node={tree} items={items} buy={shortcuts} full={full} split={split} root />
          </RecipeViewport>
          {p?.warnings.map((warning) => (
            <p key={warning}>{warning}</p>
          ))}
        </section>
      )}
      {p && result.cost && (
        <>
          <div className="metrics">
            <Metric
              label="Planned seed purchases and consumables · WL"
              value={fmt(result.cost.total)}
              detail={[
                `${fmt(p.expense)} priced seed purchases`,
                `${fmt(result.cost.knownConsumables)} priced consumables`,
                p.unpriced ? `${fmt(p.unpriced)} seeds without an ask` : '',
                result.cost.unpricedBatches
                  ? `${result.cost.unpricedBatches} batches with unknown consumable cost`
                  : '',
                result.stalePrice ? 'Includes stale asks' : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            />
            <Metric
              label="Direct purchase after stock · WL"
              value={fmt(
                amount === p.node.fromStock
                  ? 0
                  : direct === undefined
                    ? undefined
                    : (amount - p.node.fromStock) * direct.wl,
              )}
              detail={amount > p.node.fromStock && direct?.stale ? 'Stale ask' : undefined}
            />
            <Metric
              label="Critical-path growth hours"
              value={fmt(p.seconds === undefined ? undefined : p.seconds / 3600)}
              detail="Parallel growth assumed"
            />
          </div>
          <section className="panel stack">
            <h2>Inputs & steps</h2>
            {p.seedBatches.size > 0 && (
              <p>
                Workload estimates use one session per item with the selected calibration. Active time covers
                harvesting and breaking.
              </p>
            )}
            {!p.purchases.size && !p.plantings.size && !p.finalSeedsToPlant && (
              <p>
                {amount
                  ? 'The requested loose seeds are covered by owned stock.'
                  : 'Enter a quantity to plan production.'}
              </p>
            )}
            {[...p.purchases].map(([id, n]) => (
              <div className="inline" key={'buy-' + id}>
                Buy {fmt(n)} seeds of <ItemName item={items.get(id)} />
              </div>
            ))}
            {[...p.plantings].map(([id, n]) => {
              const batch = p.seedBatches.get(id);
              const work = result.workload?.get(id);
              return (
                <div className="stack" key={'splice-' + id}>
                  <div className="inline">
                    Splice {fmt(n)} trees of <ItemName item={items.get(id)} />
                  </div>
                  {batch && (
                    <>
                      <p>
                        Grow {fmt(batch.trees)} trees
                        {batch.growSeconds === undefined
                          ? ' (growth time unknown)'
                          : ` (${fmt(batch.growSeconds / 3600)} h)`}
                        . Harvest and break for {fmt(batch.requiredSeeds)} required loose seeds.
                      </p>
                      <p>
                        Estimated breaks {fmt(work?.total)} · Active minutes{' '}
                        {fmt(work?.activeTotal === undefined ? undefined : work.activeTotal / 60)} · Expected
                        seeds {fmt(work?.recovered)} · Consumables {fmt(work?.consumables)} WL
                      </p>
                      {work?.recovered !== undefined && work.recovered < batch.requiredSeeds - 1e-6 && (
                        <p role="status">
                          This batch is projected to fall short by{' '}
                          {fmt(Math.ceil(batch.requiredSeeds - work.recovered))} seeds.
                        </p>
                      )}
                    </>
                  )}
                </div>
              );
            })}
            {p.finalSeedsToPlant > 0 && (
              <div className="inline">
                Plant {fmt(p.finalSeedsToPlant)} loose seeds of <ItemName item={items.get(itemId)} />
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
