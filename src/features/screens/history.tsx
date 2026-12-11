'use client';

import { useMemo, useState } from 'react';
import { mechanicsVersion } from '@/domain/cycle';
import { resolveCycleDraft } from '@/domain/cycle/defaults';
import { inventoryAfterCycle, realizedCycleNet, type State } from '@/domain/model';
import { farmProjections } from '@/domain/portfolio';
import { quoteIndex } from '@/domain/prices';
import { date, download, Empty, fmt, ItemName } from '@/shared/ui';

type Actual = State['logs'][number];
const fields = [
  ['harvestBlocks', 'Harvested blocks'],
  ['harvestSeeds', 'Direct harvested seeds'],
  ['totalBreaks', 'Total blocks broken'],
  ['breakSeeds', 'Seeds from breaks'],
  ['recoveredBlocks', 'Blocks recovered from breaks'],
  ['replanted', 'Replanted trees'],
  ['fuel', 'Fuel Packs used'],
  ['food', 'Lucky! units used'],
] as const;
const emptyActual: Pick<
  Actual,
  (typeof fields)[number][0] | 'seedAdjustment' | 'blockAdjustment' | 'actualRevenueWl' | 'actualExpenseWl'
> = {
  harvestBlocks: 0,
  harvestSeeds: 0,
  totalBreaks: 0,
  breakSeeds: 0,
  recoveredBlocks: 0,
  replanted: 0,
  fuel: 0,
  food: 0,
  seedAdjustment: 0,
  blockAdjustment: 0,
};
export function Actuals({
  state,
  record,
  initialPlotId,
}: {
  state: State;
  record: (entry: Actual, readyAt?: string) => Promise<boolean>;
  initialPlotId?: string;
}) {
  const [selection, setId] = useState(initialPlotId);
  const id = state.plots.some((plot) => plot.id === selection) ? selection : state.plots[0]?.id;
  const [values, setValues] = useState(emptyActual);
  const [query, setQuery] = useState('');
  const plot = state.plots.find((p) => p.id === id);
  const world = state.worlds.find((w) => w.id === plot?.worldId);
  const item = state.items.find((i) => i.id === plot?.itemId);
  const nextInventory = plot && inventoryAfterCycle(plot, values);
  const unbalanced = !!nextInventory && (nextInventory.seeds < 0 || nextInventory.blocks < 0);
  const catalog = useMemo(() => new Map(state.items.map((entry) => [entry.id, entry])), [state.items]);
  const search = query.trim().toLowerCase();
  const visibleLogs = [...state.logs]
    .reverse()
    .filter((row) =>
      [row.worldName, catalog.get(row.itemId)?.name ?? row.itemId].some((name) =>
        name.toLowerCase().includes(search),
      ),
    );
  function comparisons(row: Actual) {
    try {
      const projection = JSON.parse(row.snapshot)?.projection;
      return {
        seeds:
          typeof projection?.recovered === 'number'
            ? row.harvestSeeds + row.breakSeeds - projection.recovered
            : undefined,
        breaks: typeof projection?.total === 'number' ? row.totalBreaks - projection.total : undefined,
      };
    } catch {
      return {};
    }
  }
  return (
    <div className="stack">
      {plot && world && (
        <form
          className="panel stack"
          onSubmit={async (e) => {
            e.preventDefault();
            if (unbalanced) return;
            const at = new Date().toISOString();
            const profile = state.profiles.find((p) => p.id === plot.profileId);
            const planned = farmProjections({
              ...state,
              plots: state.plots.filter((other) => other.worldId === plot.worldId),
            }).find((entry) => entry.plot.id === plot.id);
            const inputs = planned?.inputs;
            const growth =
              inputs?.growSeconds ?? resolveCycleDraft({ trees: plot.trees }, { item }).input.growSeconds;
            const quote = quoteIndex(state.quotes, Date.parse(at));
            const observed = [
              quote(plot.itemId, 'seed', 'bid'),
              quote(plot.itemId, 'seed', 'ask'),
              quote(plot.itemId, 'block', 'bid'),
              quote('fuel', 'consumable', 'ask'),
              inputs?.food && inputs.food !== 'none' ? quote(inputs.food, 'consumable', 'ask') : undefined,
            ].filter((entry) => entry !== undefined);
            const saved = await record(
              {
                ...values,
                id: crypto.randomUUID(),
                plotId: plot.id,
                itemId: plot.itemId,
                worldName: world.name,
                at,
                snapshot: JSON.stringify({
                  plot,
                  world,
                  profile,
                  mechanicsVersion,
                  inputs,
                  projection: planned?.result,
                  estimatedFields: planned?.estimatedFields,
                  quotes: observed,
                }),
              },
              values.replanted && growth !== undefined
                ? new Date(Date.parse(at) + growth * 1000).toISOString()
                : undefined,
            );
            if (saved) setValues(emptyActual);
          }}
        >
          <h2>Log a completed cycle</h2>
          <label>
            Plot
            <select
              value={id ?? ''}
              onChange={(e) => {
                setId(e.target.value);
                setValues(emptyActual);
              }}
            >
              {state.plots.map((p) => (
                <option key={p.id} value={p.id}>
                  {state.worlds.find((w) => w.id === p.worldId)?.name} ·{' '}
                  {state.items.find((i) => i.id === p.itemId)?.name}
                </option>
              ))}
            </select>
          </label>
          <p>
            {plot.trees} standing trees · {plot.seeds} loose seeds · {plot.blocks} loose blocks. Logging
            replaces the standing tree count with the replanted count and adjusts loose inventory.
          </p>
          <div className="form-grid">
            {fields.map(([key, label]) => (
              <label key={key}>
                {label}
                <input
                  type="number"
                  min="0"
                  max="1000000"
                  required
                  value={values[key]}
                  onChange={(e) => setValues({ ...values, [key]: e.target.valueAsNumber })}
                />
              </label>
            ))}
          </div>
          <details>
            <summary>Loose inventory adjustments</summary>
            <p>
              Use positive quantities for purchases or transfers in and negative quantities for sales or
              transfers out.
            </p>
            <div className="form-grid">
              {(
                [
                  ['seedAdjustment', 'Seed adjustment'],
                  ['blockAdjustment', 'Block adjustment'],
                ] as const
              ).map(([key, label]) => (
                <label key={key}>
                  {label}
                  <input
                    type="number"
                    min="-1000000"
                    max="1000000"
                    value={values[key] || ''}
                    onChange={(e) =>
                      setValues({ ...values, [key]: e.target.value === '' ? 0 : e.target.valueAsNumber })
                    }
                  />
                </label>
              ))}
            </div>
          </details>
          <details>
            <summary>Actual sales and expenses</summary>
            <div className="form-grid">
              {(
                [
                  ['actualRevenueWl', 'Sales received in WL'],
                  ['actualExpenseWl', 'Expenses paid in WL'],
                ] as const
              ).map(([key, label]) => (
                <label key={key}>
                  {label}
                  <input
                    type="number"
                    min="0"
                    max="1000000000"
                    step="any"
                    value={values[key] ?? ''}
                    onChange={(e) =>
                      setValues({
                        ...values,
                        [key]: e.target.value === '' ? undefined : e.target.valueAsNumber,
                      })
                    }
                  />
                </label>
              ))}
            </div>
            <p>
              Include all sales, seed purchases, and consumable spending for this cycle. Enter 0 when there
              was none.
            </p>
          </details>
          {nextInventory && (
            <p>
              After cycle · {fmt(nextInventory.trees)} planted trees · {fmt(nextInventory.seeds)} loose seeds
              · {fmt(nextInventory.blocks)} loose blocks
            </p>
          )}
          {unbalanced && (
            <p role="alert">
              Loose inventory would be negative. Check your counts or enter purchases and transfers.
            </p>
          )}
          <div>
            <button className="btn primary" disabled={unbalanced}>
              Record cycle
            </button>
          </div>
        </form>
      )}
      <section className="panel stack">
        <h2>Recorded actuals</h2>
        {state.logs.length > 0 && (
          <label>
            Find cycles by world or item
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
        )}
        {visibleLogs.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date · Jakarta</th>
                  <th>World</th>
                  <th>Item</th>
                  <th>Breaks</th>
                  <th>Seeds recovered</th>
                  <th>Replanted</th>
                  <th>Fuel / food</th>
                  <th>Seed variance</th>
                  <th>Break variance</th>
                  <th>Realized net WL</th>
                  <th>Snapshot</th>
                </tr>
              </thead>
              <tbody>
                {visibleLogs.map((row) => {
                  const variance = comparisons(row);
                  return (
                    <tr key={row.id}>
                      <td>{date(row.at)}</td>
                      <td>{row.worldName}</td>
                      <td>
                        <ItemName item={catalog.get(row.itemId)} />
                      </td>
                      <td>{fmt(row.totalBreaks)}</td>
                      <td>{fmt(row.harvestSeeds + row.breakSeeds)}</td>
                      <td>{fmt(row.replanted)}</td>
                      <td>
                        {row.fuel} / {row.food}
                      </td>
                      <td>{fmt(variance.seeds)}</td>
                      <td>{fmt(variance.breaks)}</td>
                      <td>{fmt(realizedCycleNet(row))}</td>
                      <td>
                        <button
                          className="btn"
                          onClick={() =>
                            download('growtree-cycle-' + row.id + '.json', JSON.stringify(row, null, 2))
                          }
                        >
                          Export
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>
            {state.logs.length
              ? 'No cycles match your search.'
              : plot
                ? 'Recorded cycles will appear here.'
                : 'Register a farm plot before recording a cycle.'}
          </Empty>
        )}
      </section>
    </div>
  );
}
