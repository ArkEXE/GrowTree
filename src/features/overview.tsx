'use client';

import { useMemo } from 'react';
import type { State } from '@/domain/model';
import { farmProjections } from '@/domain/portfolio';
import { valuePortfolio } from '@/domain/prices';
import { date, Empty, fmt, ItemName, Metric } from '@/shared/ui';

export function Overview({
  state,
  openSimulator,
  openHistory,
}: {
  state: State;
  openSimulator: (plotId?: string) => void;
  openHistory: () => void;
}) {
  const projections = useMemo(() => farmProjections(state), [state]);
  const { valuation, itemById, worldById, counts, completed, eligible, schedule } = useMemo(() => {
    const valuation = valuePortfolio(state);
    const itemById = new Map(state.items.map((item) => [item.id, item]));
    const worldById = new Map(state.worlds.map((world) => [world.id, world]));
    const targets = new Map(state.targets.map((t) => [t.itemId, t]));
    const counts = new Map<string, Set<string>>();
    const planted = new Map<string, number>();
    for (const p of state.plots)
      if (p.trees > 0) {
        const worlds = counts.get(p.itemId) ?? new Set<string>();
        worlds.add(p.worldId);
        counts.set(p.itemId, worlds);
        planted.set(p.itemId, (planted.get(p.itemId) ?? 0) + p.trees);
      }
    const eligible = state.items.filter((i) => i.rsp && !targets.get(i.id)?.skip);
    const completed = eligible.filter(
      (i) =>
        (counts.get(i.id)?.size ?? 0) >= (targets.get(i.id)?.farms ?? 2) &&
        (planted.get(i.id) ?? 0) >= (targets.get(i.id)?.trees ?? 0),
    ).length;
    const schedule = state.plots
      .filter((p) => p.trees > 0 && p.readyAt)
      .sort((a, b) => (a.readyAt ?? '').localeCompare(b.readyAt ?? ''))
      .slice(0, 8);
    return { valuation, itemById, worldById, counts, completed, eligible, schedule };
  }, [state]);
  const projectedNet = projections.flatMap((p) => (p.result?.net === undefined ? [] : [p.result.net]));
  const projectedProfit = projections.flatMap((p) =>
    p.result?.profit === undefined ? [] : [p.result.profit],
  );
  const subtotal = projectedProfit.length ? projectedProfit.reduce((a, b) => a + b, 0) : undefined;
  return (
    <div className="stack">
      <div className="metrics">
        <Metric
          label="Worlds"
          value={fmt(state.worlds.length)}
          detail={state.plots.length + ' plots · ' + counts.size + ' planted items'}
        />
        <Metric
          label="Planted trees"
          value={fmt(state.plots.reduce((n, p) => n + p.trees, 0))}
          detail="Standing trees valued as seed-equivalent"
        />
        <Metric
          label="RSP targets complete"
          value={completed + ' / ' + eligible.length}
          detail="Two planted worlds by default"
        />
        <Metric
          label="Liquidation subtotal · WL"
          value={fmt(valuation.liquid)}
          detail={valuation.liquidUnits + ' / ' + valuation.units + ' units with bids'}
        />
        <Metric
          label="Replacement subtotal · WL"
          value={fmt(valuation.replacement)}
          detail={valuation.replacementUnits + ' / ' + valuation.units + ' units with asks'}
        />
        <Metric
          label="Projected net seeds"
          value={fmt(projectedNet.length ? projectedNet.reduce((a, b) => a + b, 0) : undefined)}
          detail={projectedNet.length + ' / ' + state.plots.length + ' plots calibrated'}
        />
        <Metric
          label="Projected net · WL / cycle"
          value={fmt(subtotal)}
          detail={
            projectedProfit.length +
            ' / ' +
            state.plots.length +
            ' plots priced' +
            (subtotal === undefined
              ? ''
              : ' · ' + fmt(subtotal / 100) + ' DL · ' + fmt(subtotal / 10000) + ' BGL')
          }
        />
      </div>
      {!!valuation.staleUnits && (
        <p>{valuation.staleUnits} inventory units have a quote older than 7 days.</p>
      )}
      <div className="split">
        <section className="panel stack">
          <h2>Harvest schedule</h2>
          {schedule.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>World</th>
                    <th>Item</th>
                    <th>Ready · Jakarta</th>
                  </tr>
                </thead>
                <tbody>
                  {schedule.map((p) => (
                    <tr key={p.id}>
                      <td>{worldById.get(p.worldId)?.name}</td>
                      <td>
                        <ItemName item={itemById.get(p.itemId)} />
                      </td>
                      <td>{date(p.readyAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>Plots with a ready time appear here.</Empty>
          )}
        </section>
        <section className="panel stack">
          <h2>Seed recovery & profit</h2>
          {projections.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>World / Item</th>
                    <th>Net seeds</th>
                    <th>Buyback WL</th>
                    <th>Net WL</th>
                    <th>WL/day</th>
                  </tr>
                </thead>
                <tbody>
                  {[...projections]
                    .sort((a, b) => (b.result?.profit ?? -Infinity) - (a.result?.profit ?? -Infinity))
                    .map((p) => (
                      <tr key={p.plot.id}>
                        <td>
                          <button className="btn" onClick={() => openSimulator(p.plot.id)}>
                            {p.world?.name}
                          </button>
                          <ItemName item={p.item} />
                        </td>
                        <td>{fmt(p.result?.net)}</td>
                        <td>{fmt(p.result?.replacement)}</td>
                        <td>{fmt(p.result?.profit)}</td>
                        <td>{fmt(p.result?.day)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>Add a farm plot and attach a calibrated loadout to project its next cycle.</Empty>
          )}
        </section>
      </div>
      <section className="panel stack">
        <h2>Cycle records</h2>
        <p>
          {state.logs.length} recorded cycles. Inventory changes are reflected in current holdings. Realized
          sale proceeds are not recorded.
        </p>
        <div className="actions">
          <button className="btn" onClick={() => openHistory()}>
            Open cycle history
          </button>
          <button className="btn" onClick={() => openSimulator()}>
            Open simulator
          </button>
        </div>
      </section>
    </div>
  );
}
