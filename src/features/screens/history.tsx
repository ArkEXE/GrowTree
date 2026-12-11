'use client';

import { useState } from 'react';
import { mechanicsVersion, project, type CycleInput } from '@/domain/cycle';
import { profileInputs, type State } from '@/domain/model';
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
export function Actuals({
  state,
  record,
}: {
  state: State;
  record: (entry: Actual, readyAt?: string) => Promise<boolean>;
}) {
  const [id, setId] = useState(state.plots[0]?.id ?? '');
  const [values, setValues] = useState({
    harvestBlocks: 0,
    harvestSeeds: 0,
    totalBreaks: 0,
    breakSeeds: 0,
    recoveredBlocks: 0,
    replanted: 0,
    fuel: 0,
    food: 0,
  });
  const [error, setError] = useState('');
  const plot = state.plots.find((p) => p.id === id);
  const world = state.worlds.find((w) => w.id === plot?.worldId);
  const item = state.items.find((i) => i.id === plot?.itemId);
  function comparison(row: Actual) {
    try {
      const snapshot = JSON.parse(row.snapshot);
      return typeof snapshot.projection?.recovered === 'number'
        ? fmt(row.harvestSeeds + row.breakSeeds - snapshot.projection.recovered)
        : 'Unknown';
    } catch {
      return 'Unknown';
    }
  }
  return (
    <div className="stack">
      {plot && world && (
        <form
          className="panel stack"
          onSubmit={async (e) => {
            e.preventDefault();
            setError('');
            const at = new Date().toISOString();
            const profile = state.profiles.find((p) => p.id === plot.profileId);
            let projection;
            const inputs = {
              ...profileInputs(profile, plot.itemId),
              trees: plot.trees,
              target: plot.trees,
              capacity: world.capacity,
              rarity: item?.rarity,
            } as CycleInput;
            if (profile)
              try {
                projection = project(inputs);
              } catch {
                setError('The assigned loadout is invalid. Correct it before logging this cycle.');
                return;
              }
            await record(
              {
                ...values,
                id: crypto.randomUUID(),
                plotId: id,
                itemId: plot.itemId,
                worldName: world.name,
                at,
                snapshot: JSON.stringify({
                  plot,
                  world,
                  profile,
                  mechanicsVersion,
                  inputs,
                  projection,
                  quotes: state.quotes.filter((q) => q.itemId === plot.itemId || q.kind === 'consumable'),
                }),
              },
              values.replanted && item?.growSeconds !== undefined
                ? new Date(Date.parse(at) + item.growSeconds * 1000).toISOString()
                : undefined,
            );
          }}
        >
          <h2>Log a completed cycle</h2>
          <label>
            Plot
            <select value={id} onChange={(e) => setId(e.target.value)}>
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
                  required
                  value={values[key]}
                  onChange={(e) => setValues({ ...values, [key]: e.target.valueAsNumber })}
                />
              </label>
            ))}
          </div>
          {error && <div className="notice error">{error}</div>}
          <div>
            <button className="btn primary">Record cycle</button>
          </div>
        </form>
      )}
      <section className="panel stack">
        <h2>Recorded actuals</h2>
        {state.logs.length ? (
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
                  <th>Snapshot</th>
                </tr>
              </thead>
              <tbody>
                {[...state.logs].reverse().map((row) => (
                  <tr key={row.id}>
                    <td>{date(row.at)}</td>
                    <td>{row.worldName}</td>
                    <td>
                      <ItemName item={state.items.find((i) => i.id === row.itemId)} />
                    </td>
                    <td>{fmt(row.totalBreaks)}</td>
                    <td>{fmt(row.harvestSeeds + row.breakSeeds)}</td>
                    <td>{fmt(row.replanted)}</td>
                    <td>
                      {row.fuel} / {row.food}
                    </td>
                    <td>{comparison(row)}</td>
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
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>
            {plot ? 'Recorded cycles will appear here.' : 'Register a farm plot before recording a cycle.'}
          </Empty>
        )}
      </section>
    </div>
  );
}
