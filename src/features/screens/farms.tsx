'use client';
import { useEffect, useMemo, useState } from 'react';
import { type State } from '@/domain/model';
import { quoteIndex } from '@/domain/prices';
import { date, Empty, fmt, ItemName, ItemPicker } from '@/shared/ui';
import type { SaveWorkspace } from '@/storage/browser-store';

type World = State['worlds'][number];
type Plot = State['plots'][number];
const newWorld = (): World => ({ id: crypto.randomUUID(), name: '', capacity: 2450, notes: '', tags: '' });
const newPlot = (worldId: string, itemId: string): Plot => ({
  id: crypto.randomUUID(),
  worldId,
  itemId,
  trees: 0,
  seeds: 0,
  blocks: 0,
  notes: '',
});
const datetime = (value?: string) =>
  value ? new Date(Date.parse(value) + 7 * 3600000).toISOString().slice(0, 16) : '';
const utc = (value: string) => (value ? new Date(value + '+07:00').toISOString() : undefined);
export function Farms({
  state,
  save,
  openCycle,
  logCycle,
}: {
  state: State;
  save: SaveWorkspace;
  openCycle: (plot?: string) => void;
  logCycle: (plotId: string) => void;
}) {
  const [world, setWorld] = useState<World>();
  const [plot, setPlot] = useState<Plot>();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('name');
  const [selected, setSelected] = useState<string[]>([]);
  const [tags, setTags] = useState('');
  const items = useMemo(() => new Map(state.items.map((i) => [i.id, i])), [state.items]);
  const price = useMemo(() => quoteIndex(state.quotes), [state.quotes]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const rows = useMemo(() => {
    const groups = new Map<string, Plot[]>();
    for (const p of state.plots) {
      const ps = groups.get(p.worldId) ?? [];
      ps.push(p);
      groups.set(p.worldId, ps);
    }
    const result = state.worlds
      .flatMap<{ w: World; p?: Plot; status: string }>((w) => {
        const plots = groups.get(w.id) ?? [];
        if (!plots.length) return [{ w, p: undefined, status: 'Empty' }];
        return plots.map((p) => ({
          w,
          p,
          status:
            p.trees === 0
              ? 'Empty'
              : !p.readyAt
                ? 'Unknown'
                : Date.parse(p.readyAt) <= now
                  ? 'Ready'
                  : 'Growing',
        }));
      })
      .filter(
        (row) =>
          (filter === 'all' || row.status === filter) &&
          [row.w.name, row.w.tags, row.p?.itemId && items.get(row.p.itemId)?.name].some((v) =>
            v?.toLowerCase().includes(query.toLowerCase()),
          ),
      );
    return result.sort((a, b) =>
      sort === 'trees'
        ? (b.p?.trees ?? 0) - (a.p?.trees ?? 0)
        : sort === 'ready'
          ? (Date.parse(a.p?.readyAt ?? '') || Infinity) - (Date.parse(b.p?.readyAt ?? '') || Infinity)
          : a.w.name.localeCompare(b.w.name),
    );
  }, [state.worlds, state.plots, items, query, filter, sort, now]);
  return (
    <div className="stack">
      <div className="actions">
        <button
          className="btn primary"
          onClick={() => {
            setWorld(newWorld());
            setPlot(undefined);
          }}
        >
          ＋ Add world
        </button>
        <button
          className="btn"
          disabled={!state.worlds.length}
          onClick={() => {
            setWorld(undefined);
            setPlot(newPlot(state.worlds[0].id, state.items[0]?.id ?? ''));
          }}
        >
          Add plot
        </button>
      </div>
      {world && (
        <form
          className="panel stack"
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              await save(
                { ...state, worlds: [...state.worlds.filter((w) => w.id !== world.id), world] },
                'World saved.',
              )
            )
              setWorld(undefined);
          }}
        >
          <h2>{state.worlds.some((w) => w.id === world.id) ? 'Edit world' : 'New world'}</h2>
          <div className="form-grid">
            <label>
              World name
              <input
                required
                value={world.name}
                onChange={(e) => setWorld({ ...world, name: e.target.value })}
              />
            </label>
            <label>
              Tree capacity
              <input
                type="number"
                min="0"
                required
                value={world.capacity}
                onChange={(e) => setWorld({ ...world, capacity: e.target.valueAsNumber })}
              />
            </label>
            <label>
              Tags
              <input value={world.tags} onChange={(e) => setWorld({ ...world, tags: e.target.value })} />
            </label>
            <label>
              World notes
              <input value={world.notes} onChange={(e) => setWorld({ ...world, notes: e.target.value })} />
            </label>
          </div>
          <div className="actions">
            <button className="btn primary">Save world</button>
            <button type="button" className="btn" onClick={() => setWorld(undefined)}>
              Cancel
            </button>
            {state.worlds.some((w) => w.id === world.id) && (
              <button
                className="btn danger"
                type="button"
                onClick={async () => {
                  if (confirm('Delete this world and its active plots? Cycle history will be retained.'))
                    if (
                      await save(
                        {
                          ...state,
                          worlds: state.worlds.filter((w) => w.id !== world.id),
                          plots: state.plots.filter((p) => p.worldId !== world.id),
                        },
                        'World deleted.',
                      )
                    )
                      setWorld(undefined);
                }}
              >
                Delete world
              </button>
            )}
          </div>
        </form>
      )}
      {plot && (
        <form
          className="panel stack"
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              await save(
                { ...state, plots: [...state.plots.filter((p) => p.id !== plot.id), plot] },
                'Plot saved.',
              )
            )
              setPlot(undefined);
          }}
        >
          <h2>Farm plot</h2>
          <ItemPicker
            items={state.items}
            value={plot.itemId}
            onChange={(itemId) => setPlot({ ...plot, itemId })}
          />
          <div className="form-grid">
            <label>
              World
              <select value={plot.worldId} onChange={(e) => setPlot({ ...plot, worldId: e.target.value })}>
                {state.worlds.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </label>
            {(['trees', 'seeds', 'blocks'] as const).map((key) => (
              <label key={key}>
                {key === 'trees' ? 'Planted trees' : key === 'seeds' ? 'Loose seeds' : 'Loose blocks'}
                <input
                  required
                  type="number"
                  min="0"
                  value={plot[key]}
                  onChange={(e) => setPlot({ ...plot, [key]: e.target.valueAsNumber })}
                />
              </label>
            ))}
            <label>
              Planted at · Jakarta
              <input
                type="datetime-local"
                value={datetime(plot.plantedAt)}
                onChange={(e) => {
                  const plantedAt = utc(e.target.value),
                    growth = items.get(plot.itemId)?.growSeconds;
                  setPlot({
                    ...plot,
                    plantedAt,
                    readyAt:
                      plantedAt && growth !== undefined
                        ? new Date(Date.parse(plantedAt) + growth * 1000).toISOString()
                        : plot.readyAt,
                  });
                }}
              />
            </label>
            <label>
              Ready at · Jakarta
              <input
                type="datetime-local"
                value={datetime(plot.readyAt)}
                onChange={(e) => setPlot({ ...plot, readyAt: utc(e.target.value) })}
              />
            </label>
            <label>
              Equipment profile
              <select
                value={plot.profileId ?? ''}
                onChange={(e) => setPlot({ ...plot, profileId: e.target.value || undefined })}
              >
                <option value="">None</option>
                {state.profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Plot notes
              <input value={plot.notes} onChange={(e) => setPlot({ ...plot, notes: e.target.value })} />
            </label>
          </div>
          <div className="actions">
            <button className="btn primary">Save plot</button>
            <button type="button" className="btn" onClick={() => setPlot(undefined)}>
              Cancel
            </button>
            {state.plots.some((p) => p.id === plot.id) && (
              <button
                type="button"
                className="btn danger"
                onClick={async () => {
                  if (confirm('Delete this active plot? Cycle history will be retained.'))
                    if (
                      await save(
                        { ...state, plots: state.plots.filter((p) => p.id !== plot.id) },
                        'Plot deleted.',
                      )
                    )
                      setPlot(undefined);
                }}
              >
                Delete plot
              </button>
            )}
          </div>
        </form>
      )}
      <section className="panel stack">
        <div className="form-grid">
          <label>
            Search farms
            <input
              placeholder="World, item, or tags"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <label>
            Status
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              {['all', 'Growing', 'Ready', 'Empty', 'Unknown'].map((s) => (
                <option key={s} value={s}>
                  {s === 'all' ? 'All statuses' : s}
                </option>
              ))}
            </select>
          </label>
          <label>
            Sort by
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="name">World name</option>
              <option value="trees">Planted trees</option>
              <option value="ready">Ready time</option>
            </select>
          </label>
        </div>
        {!!selected.length && (
          <div className="actions">
            <label>
              Tags for {selected.length} selected worlds
              <input value={tags} onChange={(e) => setTags(e.target.value)} />
            </label>
            <button
              className="btn"
              onClick={() =>
                void save(
                  {
                    ...state,
                    worlds: state.worlds.map((w) => (selected.includes(w.id) ? { ...w, tags } : w)),
                  },
                  'Selected worlds updated.',
                )
              }
            >
              Apply tags
            </button>
            <button className="btn" onClick={() => setSelected([])}>
              Clear selection
            </button>
          </div>
        )}
        {!rows.length ? (
          <Empty>
            {state.worlds.length
              ? 'No farms match your filters.'
              : 'Add a world, then create an item plot to track its inventory and harvest.'}
          </Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>World</th>
                  <th>Item</th>
                  <th>Trees / cap.</th>
                  <th>Seeds</th>
                  <th>Blocks</th>
                  <th>Ready · Jakarta</th>
                  <th>Bid value · WL</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ w, p, status }) => {
                  const seed = p ? price(p.itemId, 'seed', 'bid') : undefined,
                    block = p ? price(p.itemId, 'block', 'bid') : undefined;
                  const value =
                    p && ((seed && p.trees + p.seeds > 0) || (block && p.blocks > 0))
                      ? (seed?.wl ?? 0) * (p.trees + p.seeds) + (block?.wl ?? 0) * p.blocks
                      : undefined;
                  const partial = p && ((!seed && p.trees + p.seeds > 0) || (!block && p.blocks > 0));
                  return (
                    <tr key={p?.id ?? w.id}>
                      <td>
                        <label className="inline">
                          <input
                            aria-label={'Select ' + w.name}
                            type="checkbox"
                            checked={selected.includes(w.id)}
                            onChange={(e) =>
                              setSelected((s) =>
                                e.target.checked ? [...s, w.id] : s.filter((id) => id !== w.id),
                              )
                            }
                          />
                          <button
                            type="button"
                            className="btn"
                            onClick={() => {
                              setWorld(w);
                              setPlot(undefined);
                            }}
                          >
                            {w.name}
                          </button>
                        </label>
                        {w.tags && <small>{w.tags}</small>}
                      </td>
                      <td>{p ? <ItemName item={items.get(p.itemId)} /> : '—'}</td>
                      <td>
                        {fmt(p?.trees ?? 0)} / {fmt(w.capacity)}
                      </td>
                      <td>{fmt(p?.seeds ?? 0)}</td>
                      <td>{fmt(p?.blocks ?? 0)}</td>
                      <td>
                        <span className="pill">{status}</span> {date(p?.readyAt)}
                      </td>
                      <td>
                        {fmt(value)} {value !== undefined && (partial ? '· partial' : '')}{' '}
                        {(seed?.stale || block?.stale) && '· stale'}
                      </td>
                      <td>
                        <div className="actions">
                          {p && (
                            <>
                              <button
                                className="btn"
                                onClick={() => {
                                  setPlot(p);
                                  setWorld(undefined);
                                }}
                              >
                                Edit plot
                              </button>
                              <button className="btn" onClick={() => openCycle(p.id)}>
                                Simulate
                              </button>
                              <button className="btn" onClick={() => logCycle(p.id)}>
                                Log cycle
                              </button>
                            </>
                          )}
                          <button
                            className="btn"
                            onClick={() => {
                              setWorld(undefined);
                              setPlot(newPlot(w.id, state.items[0]?.id ?? ''));
                            }}
                          >
                            ＋ Plot
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
