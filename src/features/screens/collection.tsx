'use client';

import { useMemo, useState } from 'react';
import type { CollectionMassingTarget } from '@/domain/massing';
import { isBrowsableCatalogItem, type State } from '@/domain/model';
import { collectionProgress, farmProjections } from '@/domain/portfolio';
import type { SaveWorkspace } from '@/storage/browser-store';
import { fmt, ItemName, Metric } from '@/shared/ui';

export function Collection({
  state,
  save,
  allItems = false,
  openItem,
  openShortfall,
}: {
  state: State;
  save: SaveWorkspace;
  allItems?: boolean;
  openItem: (id: string, dest: 'Simulator' | 'Massing') => void;
  openShortfall: (target: CollectionMassingTarget) => void;
}) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('name');
  const [kind, setKind] = useState('all');
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<State['targets'][number]>();
  const projections = useMemo(() => farmProjections(state), [state]);
  const grouped = useMemo(() => {
    const rows = new Map<string, typeof projections>();
    for (const p of projections) {
      const group = rows.get(p.plot.itemId) ?? [];
      group.push(p);
      rows.set(p.plot.itemId, group);
    }
    return rows;
  }, [projections]);
  const itemById = useMemo(() => new Map(state.items.map((item) => [item.id, item])), [state.items]);
  const rows = useMemo(() => {
    const targetById = new Map(state.targets.map((target) => [target.itemId, target]));
    return state.items
      .filter((i) => isBrowsableCatalogItem(i.id) && (allItems || i.rsp))
      .map((item) => {
        const assigned = targetById.get(item.id);
        const target = assigned ?? { itemId: item.id, farms: 2, skip: false };
        const farms = grouped.get(item.id) ?? [];
        const progress = collectionProgress(farms, target.skip ? undefined : target.trees);
        const { worlds, planted } = progress;
        const shortfall =
          progress.seedsToAcquire !== undefined && progress.seedsToAcquire > 0
            ? { itemId: item.id, trees: progress.seedsToAcquire, reservedSeeds: progress.looseSeeds }
            : undefined;
        const status =
          !assigned && !item.rsp
            ? 'No target'
            : target.skip
              ? 'Skipped'
              : worlds >= target.farms && planted >= (target.trees ?? 0)
                ? 'Complete'
                : worlds
                  ? 'Partial'
                  : 'Missing';
        function combine(key: 'net' | 'profit' | 'activeTotal' | 'consumables') {
          return farms.length && farms.every((p) => p.result?.[key] !== undefined)
            ? farms.reduce((n, p) => n + (p.result?.[key] ?? 0), 0)
            : undefined;
        }
        return {
          item,
          target,
          ...progress,
          shortfall,
          status,
          net: combine('net'),
          profit: combine('profit'),
          active: combine('activeTotal'),
          cost: combine('consumables'),
        };
      });
  }, [state.items, state.targets, allItems, grouped]);
  const search = query.trim().toLowerCase();
  const visible = rows.filter(
    (r) =>
      r.item.name.toLowerCase().includes(search) &&
      (kind === 'all' ||
        (kind === 'splice' && !!(r.item.recipe || r.item.spliceSource)) ||
        (kind === 'recipe' && !!r.item.recipe) ||
        (kind === 'seed' && (r.item.seedDrop === 'documented' || r.item.seedDrop === 'guide')) ||
        (kind === 'farmable' && !!r.item.farmabilitySource) ||
        (kind === 'non-rsp' && !r.item.rsp)) &&
      (filter === 'all' ||
        filter === r.status ||
        (filter === 'unfarmable' && r.retention !== undefined && r.retention < 1) ||
        (filter === 'sustainable' && r.retention !== undefined && r.retention >= 1) ||
        (filter === 'unknown' && r.retention === undefined)),
  );
  function value(row: (typeof rows)[number]) {
    return sort === 'retention'
      ? row.retention
      : sort === 'net'
        ? row.net
        : sort === 'profit'
          ? row.profit
          : sort === 'active'
            ? row.active
            : row.cost;
  }
  visible.sort((a, b) => {
    const byName = a.item.name.localeCompare(b.item.name);
    if (sort === 'name') return byName;
    return (value(b) ?? -Infinity) - (value(a) ?? -Infinity) || byName;
  });
  const pages = Math.max(1, Math.ceil(visible.length / 60));
  const shown = Math.min(page, pages - 1);
  const displayed = visible.slice(shown * 60, (shown + 1) * 60);
  return (
    <div className="stack">
      <div className="metrics">
        {allItems ? (
          <>
            <Metric label="Catalog items" value={rows.length} />
            <Metric
              label="Splicable"
              value={rows.filter((r) => r.item.spliceSource || r.item.recipe).length}
            />
            <Metric label="Recipes with ingredients" value={rows.filter((r) => r.item.recipe).length} />
            <Metric
              label="Items with seed evidence"
              value={
                rows.filter((r) => r.item.seedDrop === 'documented' || r.item.seedDrop === 'guide').length
              }
            />
          </>
        ) : (
          ['Complete', 'Partial', 'Missing', 'Skipped'].map((s) => (
            <Metric key={s} label={s} value={rows.filter((r) => r.status === s).length} />
          ))
        )}
      </div>
      {editing && (
        <form
          className="panel stack"
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              await save(
                { ...state, targets: [...state.targets.filter((t) => t.itemId !== editing.itemId), editing] },
                'Collection target saved.',
              )
            )
              setEditing(undefined);
          }}
        >
          <h2>Target · {state.items.find((i) => i.id === editing.itemId)?.name}</h2>
          <div className="form-grid">
            <label>
              Planted-world target
              <input
                type="number"
                min="0"
                required
                value={editing.farms}
                onChange={(e) => setEditing({ ...editing, farms: e.target.valueAsNumber })}
              />
            </label>
            <label>
              Optional tree target
              <input
                type="number"
                min="0"
                value={editing.trees ?? ''}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    trees: e.target.value === '' ? undefined : e.target.valueAsNumber,
                  })
                }
              />
            </label>
            <label className="inline">
              <input
                type="checkbox"
                checked={editing.skip}
                onChange={(e) => setEditing({ ...editing, skip: e.target.checked })}
              />
              Skip item
            </label>
          </div>
          <div className="actions">
            <button className="btn primary">Save target</button>
            <button type="button" className="btn" onClick={() => setEditing(undefined)}>
              Cancel
            </button>
          </div>
        </form>
      )}
      <section className="panel stack">
        <h2>{allItems ? 'Items and eligibility' : 'Rare Seed Pack items'}</h2>
        <div className="form-grid">
          <label>
            Search items
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
            />
          </label>
          {allItems && (
            <label>
              Eligibility
              <select
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value);
                  setPage(0);
                }}
              >
                <option value="all">All known entries</option>
                <option value="non-rsp">Outside the Rare Seed Pack</option>
                <option value="splice">Splicable</option>
                <option value="recipe">Recipe ingredients available</option>
                <option value="seed">Seed evidence</option>
                <option value="farmable">Listed in farmability guide</option>
              </select>
            </label>
          )}
          <label>
            Filter
            <select
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setPage(0);
              }}
            >
              {[
                'all',
                'Complete',
                'Partial',
                'Missing',
                'Skipped',
                'unfarmable',
                'sustainable',
                'unknown',
              ].map((f) => (
                <option key={f} value={f}>
                  {f === 'all'
                    ? 'All items'
                    : f === 'unfarmable'
                      ? 'Unfarmable with assigned loadouts'
                      : f === 'sustainable'
                        ? 'Sustainable with assigned loadouts'
                        : f === 'unknown'
                          ? 'Unknown sustainability'
                          : f}
                </option>
              ))}
            </select>
          </label>
          <label>
            Sort
            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(0);
              }}
            >
              <option value="name">Item name</option>
              <option value="retention">Replant coverage</option>
              <option value="net">Net seeds</option>
              <option value="profit">Net WL</option>
              <option value="active">Active hours</option>
              <option value="cost">Consumables WL</option>
            </select>
          </label>
        </div>
        <p>
          {visible.length} of {rows.length} items. Replant coverage pools expected recovery and replant
          targets from planted plots using their assigned loadouts. Seeds to acquire assumes all loose seeds
          of that item are available for the tree target.{' '}
          {allItems && 'Seed-drop status stays unknown where evidence is unavailable.'}
        </p>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Item</th>
                {allItems && (
                  <>
                    <th>Seed drop</th>
                    <th>Splicing</th>
                  </>
                )}
                <th>Rarity</th>
                <th>Worlds</th>
                <th>Trees</th>
                <th>To plant</th>
                <th>Loose seeds</th>
                <th>Seeds to acquire</th>
                <th>Replant coverage</th>
                <th>Net seeds</th>
                <th>Net WL</th>
                <th>Active hours</th>
                <th>Consumables WL</th>
                <th>Status</th>
                <th>Source</th>
                <th>Target</th>
              </tr>
            </thead>
            <tbody>
              {displayed.map(({ shortfall, ...r }) => (
                <tr key={r.item.id}>
                  <td>
                    <ItemName item={r.item} />
                    {allItems && r.item.rsp && <small>Rare Seed Pack</small>}
                  </td>
                  {allItems && (
                    <>
                      <td>
                        {r.item.seedDropSource ? (
                          <a href={r.item.seedDropSource}>
                            {r.item.seedDrop === 'never'
                              ? 'No drop'
                              : r.item.seedDrop === 'guide'
                                ? 'Guide evidence'
                                : 'Documented drop'}
                          </a>
                        ) : (
                          'Unknown'
                        )}
                      </td>
                      <td>
                        {r.item.recipe || r.item.spliceSource ? (
                          <button
                            type="button"
                            className="recipe-link"
                            aria-label={`Open recipe tree for ${r.item.name}`}
                            onClick={() => openItem(r.item.id, 'Massing')}
                          >
                            {r.item.recipe?.map((id) => itemById.get(id)?.name ?? id).join(' + ') ??
                              'Listed · ingredients unknown'}
                          </button>
                        ) : (
                          'Unknown'
                        )}
                      </td>
                    </>
                  )}
                  <td>{fmt(r.item.rarity)}</td>
                  <td>
                    {r.worlds} / {r.status === 'No target' ? '—' : r.target.farms}
                  </td>
                  <td>
                    {fmt(r.planted)} / {fmt(r.target.trees)}
                  </td>
                  <td>{r.toPlant === undefined ? '—' : fmt(r.toPlant)}</td>
                  <td>{fmt(r.looseSeeds)}</td>
                  <td>{r.seedsToAcquire === undefined ? '—' : fmt(r.seedsToAcquire)}</td>
                  <td>{r.retention === undefined ? 'Unknown' : `${fmt(r.retention * 100)}%`}</td>
                  <td>{fmt(r.net)}</td>
                  <td>{fmt(r.profit)}</td>
                  <td>{fmt(r.active === undefined ? undefined : r.active / 3600)}</td>
                  <td>{fmt(r.cost)}</td>
                  <td>
                    <span className="pill">{r.status}</span>
                  </td>
                  <td>{r.item.source && <a href={r.item.source}>Source</a>}</td>
                  <td>
                    <div className="actions">
                      <button className="btn" onClick={() => setEditing(r.target)}>
                        {r.status === 'No target' ? 'Set target' : 'Edit target'}
                      </button>
                      <button className="btn" onClick={() => openItem(r.item.id, 'Simulator')}>
                        Simulate
                      </button>
                      {shortfall ? (
                        <button className="btn" onClick={() => openShortfall(shortfall)}>
                          Plan shortfall
                        </button>
                      ) : (
                        r.item.recipe && (
                          <button className="btn" onClick={() => openItem(r.item.id, 'Massing')}>
                            Plan splice
                          </button>
                        )
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {pages > 1 && (
          <div className="actions">
            <button className="btn" disabled={shown === 0} onClick={() => setPage(shown - 1)}>
              Previous
            </button>
            <span>
              Page {shown + 1} of {pages}
            </span>
            <button className="btn" disabled={shown + 1 === pages} onClick={() => setPage(shown + 1)}>
              Next
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
