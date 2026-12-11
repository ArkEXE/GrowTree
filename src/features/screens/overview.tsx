'use client';

import { useMemo, useState } from 'react';
import { realizedCycleNet, type State } from '@/domain/model';
import { farmProjections, farmRankings, rankFarms } from '@/domain/portfolio';
import { valuePortfolio } from '@/domain/prices';
import { date, Empty, fmt, ItemName, Metric } from '@/shared/ui';

export function Overview({
  state,
  openSimulator,
  openHistory,
}: {
  state: State;
  openSimulator: (plotId?: string) => void;
  openHistory: (plotId?: string) => void;
}) {
  const [ranking, setRanking] = useState<keyof typeof farmRankings>('profit');
  const [deficitsOnly, setDeficitsOnly] = useState(false);
  const projections = useMemo(() => farmProjections(state).filter(({ plot }) => plot.trees > 0), [state]);
  const ranked = useMemo(
    () =>
      rankFarms(
        projections.filter(({ result }) => !deficitsOnly || (result?.net ?? 0) < 0),
        ranking,
      ),
    [projections, deficitsOnly, ranking],
  );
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
  const realized = useMemo(() => {
    let total = 0;
    let reported = 0;
    for (const cycle of state.logs) {
      const net = realizedCycleNet(cycle);
      if (net === undefined) continue;
      total += net;
      reported++;
    }
    return { total, reported };
  }, [state.logs]);
  return (
    <div className="stack">
      <div className="metrics overview-metrics">
        <Metric
          label="Worlds"
          value={fmt(state.worlds.length)}
          detail={state.plots.length + ' plots · ' + counts.size + ' planted items'}
        />
        <Metric
          label="Planted trees"
          value={fmt(state.plots.reduce((n, p) => n + p.trees, 0))}
          detail="Valued as seed equivalents"
        />
        <Metric
          label="RSP targets complete"
          value={completed + ' / ' + eligible.length}
          detail="Default: two worlds per item"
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
          detail={projectedNet.length + ' / ' + projections.length + ' planted plots with estimates'}
        />
        <Metric
          label="Projected net · WL / cycle"
          value={fmt(subtotal)}
          detail={
            projectedProfit.length +
            ' / ' +
            projections.length +
            ' plots priced' +
            (subtotal === undefined
              ? ''
              : ' · ' + fmt(subtotal / 100) + ' DL · ' + fmt(subtotal / 10000) + ' BGL')
          }
        />
        {state.logs.length > 0 && (
          <Metric
            label="Realized net subtotal · WL"
            value={fmt(realized.reported ? realized.total : undefined)}
            detail={realized.reported + ' / ' + state.logs.length + ' cycles with actual sales and expenses'}
          />
        )}
      </div>
      {!!valuation.staleUnits && (
        <p>{valuation.staleUnits} inventory units have a quote older than 7 days.</p>
      )}
      <div className="stack">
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
                    <th>Cycle</th>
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
                      <td>
                        <button className="btn" onClick={() => openHistory(p.id)}>
                          Log cycle
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>No harvests scheduled.</Empty>
          )}
        </section>
        <section className="panel stack">
          <h2>Seed recovery & profit</h2>
          {projections.length > 0 && (
            <div className="form-grid">
              <label>
                Rank planted plots by
                <select
                  value={ranking}
                  onChange={(e) => setRanking(e.target.value as keyof typeof farmRankings)}
                >
                  {Object.entries(farmRankings).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="inline">
                <input
                  type="checkbox"
                  checked={deficitsOnly}
                  onChange={(e) => setDeficitsOnly(e.target.checked)}
                />
                Projected seed deficits only
              </label>
            </div>
          )}
          {ranked.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>World / Item</th>
                    <th>Net seeds</th>
                    <th>Buyback WL</th>
                    <th>Net WL</th>
                    <th>WL/day</th>
                    <th>WL/active h</th>
                    <th>Active h</th>
                    <th>Replant coverage</th>
                  </tr>
                </thead>
                <tbody>
                  {ranked.map((p) => (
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
                      <td>{fmt(p.result?.hour)}</td>
                      <td>
                        {fmt(p.result?.activeTotal === undefined ? undefined : p.result.activeTotal / 3600)}
                      </td>
                      <td>
                        {p.result?.retention === undefined ? 'Unknown' : `${fmt(p.result.retention * 100)}%`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>
              {deficitsOnly
                ? 'No planted plots have a projected seed deficit.'
                : 'Add planted trees to a farm plot to see projections.'}
            </Empty>
          )}
        </section>
      </div>
      <section className="panel stack">
        <h2>Cycle records</h2>
        <p>{fmt(state.logs.length)} recorded · Inventory updated after each cycle</p>
        <div className="actions">
          <button className="btn" onClick={() => openHistory()}>
            Cycle history
          </button>
          <button className="btn" onClick={() => openSimulator()}>
            Cycle simulator
          </button>
        </div>
      </section>
    </div>
  );
}
