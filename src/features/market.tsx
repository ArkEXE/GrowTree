'use client';

import { useMemo, useState } from 'react';
import type { State } from '@/domain/model';
import { parsePrice, quoteIndex } from '@/domain/prices';
import type { SaveWorkspace } from '@/storage/browser-store';
import { csv } from '@/storage/transfers';
import { date, download, Empty, ItemName, ItemPicker, Sprite } from '@/shared/ui';
import { EquipmentIcon, equipmentId } from '@/shared/equipment-icon';

type Quote = State['quotes'][number];

function MarketSprite({ value, item }: { value: string; item?: State['items'][number] }) {
  const id = equipmentId(value);
  if (id) return <EquipmentIcon id={id} decorative />;
  return <Sprite item={item} decorative />;
}

export function Market({
  state,
  save,
  importCsv,
}: {
  state: State;
  save: SaveWorkspace;
  importCsv: (f?: File) => void;
}) {
  const [itemId, setItemId] = useState(state.items[0]?.id ?? '');
  const [kind, setKind] = useState<Quote['kind']>('seed');
  const [asset, setAsset] = useState('fuel');
  const [side, setSide] = useState<Quote['side']>('bid');
  const [offer, setOffer] = useState('');
  const [source, setSource] = useState('Manual');
  const [filter, setFilter] = useState('');
  const wl = parsePrice(offer);
  const prices = useMemo(() => quoteIndex(state.quotes), [state.quotes]);
  const names = new Map(state.items.map((x) => [x.id, x]));
  const byName = new Map(state.items.map((item) => [item.name.toLowerCase(), item]));
  const catalogItem = (value: string) => names.get(value) ?? byName.get(value.trim().toLowerCase());
  const labels: Record<string, string> = {
    fuel: 'Fuel Pack',
    song: 'Songpyeon',
    clover: 'Lucky Clover',
    guild: 'Guild Potion – Blocks',
  };
  const rows = [...state.quotes]
    .filter((q) =>
      (catalogItem(q.itemId)?.name ?? labels[q.itemId] ?? q.itemId)
        .toLowerCase()
        .includes(filter.toLowerCase()),
    )
    .sort((a, b) => b.at.localeCompare(a.at));
  return (
    <div className="stack">
      <form
        className="panel stack"
        onSubmit={async (e) => {
          e.preventDefault();
          if (wl === undefined) return;
          if (
            await save(
              {
                ...state,
                quotes: [
                  ...state.quotes,
                  {
                    id: crypto.randomUUID(),
                    itemId: kind === 'seed' || kind === 'block' ? itemId : asset,
                    kind,
                    side,
                    wl,
                    at: new Date().toISOString(),
                    source,
                    confidence: 'manual',
                  },
                ],
              },
              'Quote saved.',
            )
          )
            setOffer('');
        }}
      >
        <h2>Manual offer</h2>
        <div className="form-grid">
          <label>
            Asset class
            <select
              value={kind}
              onChange={(e) => {
                const next = e.target.value as Quote['kind'];
                setKind(next);
                setAsset(next === 'gear' ? '' : 'fuel');
              }}
            >
              <option>seed</option>
              <option>block</option>
              <option>consumable</option>
              <option>gear</option>
            </select>
          </label>
          <label>
            Side
            <select value={side} onChange={(e) => setSide(e.target.value as Quote['side'])}>
              <option value="bid">Bid · trader buys</option>
              <option value="ask">Ask · trader sells</option>
            </select>
          </label>
          <label>
            Offer
            <input
              required
              placeholder="200/WL or 5 WL each"
              value={offer}
              onChange={(e) => setOffer(e.target.value)}
            />
          </label>
          <label>
            Source
            <input required value={source} onChange={(e) => setSource(e.target.value)} />
          </label>
        </div>
        {kind === 'seed' || kind === 'block' ? (
          <ItemPicker items={state.items} value={itemId} onChange={setItemId} />
        ) : kind === 'consumable' ? (
          <label>
            Consumable
            <span className="picker-select">
              <MarketSprite value={asset} item={catalogItem(asset)} />
              <select value={asset} onChange={(e) => setAsset(e.target.value)}>
                {Object.entries(labels).map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </span>
          </label>
        ) : (
          <label>
            Gear name or ID
            <span className="picker-select">
              <MarketSprite value={asset} item={catalogItem(asset)} />
              <input required value={asset} onChange={(e) => setAsset(e.target.value)} />
            </span>
          </label>
        )}
        <div className="actions">
          <button className="btn primary" disabled={wl === undefined}>
            Save quote
          </button>
          <p>
            {offer &&
              (wl === undefined ? 'Use an explicit WL, DL or BGL denomination.' : String(wl) + ' WL / unit')}
          </p>
        </div>
      </form>
      <section className="panel stack">
        <h2>Quote history</h2>
        <div className="form-grid">
          <label>
            Search quote items
            <input value={filter} onChange={(e) => setFilter(e.target.value)} />
          </label>
          <label>
            Import quotes CSV
            <input
              type="file"
              accept=".csv"
              onChange={(e) => {
                importCsv(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>
        </div>
        <div className="actions">
          <button
            className="btn"
            onClick={() =>
              download(
                'growtree-quotes.csv',
                csv(
                  state.quotes.map((q) => ({ ...q, offer: q.wl + ' WL each' })),
                  ['itemId', 'kind', 'side', 'offer', 'at', 'source', 'samples', 'confidence'],
                ),
                'text/csv',
              )
            }
          >
            Export quotes CSV
          </button>
        </div>
        {rows.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Kind</th>
                  <th>Side</th>
                  <th>WL / unit</th>
                  <th>Source</th>
                  <th>Time · Jakarta</th>
                  <th>Confidence</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((q) => (
                  <tr key={q.id}>
                    <td>
                      {catalogItem(q.itemId) ? (
                        <ItemName item={catalogItem(q.itemId)} />
                      ) : (
                        <span className="item">
                          <MarketSprite value={q.itemId} />
                          {labels[q.itemId] ?? q.itemId}
                        </span>
                      )}
                    </td>
                    <td>{q.kind}</td>
                    <td>{q.side}</td>
                    <td>{q.wl}</td>
                    <td>{q.source}</td>
                    <td>{date(q.at)}</td>
                    <td>
                      {q.confidence}
                      {q.samples === undefined ? '' : ' · ' + q.samples}
                    </td>
                    <td>
                      {prices(q.itemId, q.kind, q.side)?.id !== q.id
                        ? 'Historical'
                        : prices(q.itemId, q.kind, q.side)?.stale
                          ? 'Stale'
                          : 'Current'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>Saved quotes appear here. Automatic market feeds are unavailable.</Empty>
        )}
      </section>
    </div>
  );
}
