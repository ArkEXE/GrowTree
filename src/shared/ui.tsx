'use client';
import { useMemo, useRef, useState } from 'react';
import { isBrowsableCatalogItem, type Item } from '@/domain/model';
import { siteAsset } from '@/shared/site-path';
import { catalogSprite } from '@/shared/catalog-sprite';

const formatter = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });
const dateFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Jakarta',
  dateStyle: 'medium',
  timeStyle: 'short',
});
export const fmt = (n: number | undefined) => (n === undefined ? 'Unknown' : formatter.format(n));
export const date = (v?: string) => (v ? dateFormatter.format(new Date(v)) : '—');
export function download(name: string, data: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function Sprite({
  item,
  decorative = false,
}: {
  item?: Pick<Item, 'itemIcon' | 'name' | 'parentId'>;
  decorative?: boolean;
}) {
  const path = item && catalogSprite(item)?.path;
  const [broken, setBroken] = useState<string>();
  return path && broken !== path ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className="sprite"
      src={siteAsset(path)}
      alt={decorative ? '' : item.name}
      loading="lazy"
      decoding="async"
      onError={() => setBroken(path)}
    />
  ) : (
    <span
      className="sprite placeholder"
      title="Item sprite unavailable"
      aria-label={decorative ? undefined : 'Item sprite unavailable'}
      aria-hidden={decorative || undefined}
      role={decorative ? undefined : 'img'}
    >
      ?
    </span>
  );
}
export function ItemName({ item }: { item?: Item }) {
  return (
    <span className="item">
      <Sprite item={item} />
      {item?.name ?? 'Unknown item'}
    </span>
  );
}
export function ItemPicker({
  items,
  value,
  onChange,
  label = 'Item',
}: {
  items: Item[];
  value: string;
  onChange: (id: string) => void;
  label?: string;
}) {
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState(false);
  const disclosure = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);
  const item = items.find((i) => i.id === value);
  const catalog = useMemo(
    () => items.filter((i) => isBrowsableCatalogItem(i.id)).sort((a, b) => a.name.localeCompare(b.name)),
    [items],
  );
  const normalizedQuery = query.trim().toLowerCase();
  const matches = useMemo(
    () => (normalizedQuery ? catalog.filter((i) => i.name.toLowerCase().includes(normalizedQuery)) : catalog),
    [catalog, normalizedQuery],
  );
  return (
    <details
      className="item-picker"
      ref={disclosure}
      onToggle={(event) => setExpanded(event.currentTarget.open)}
    >
      <summary ref={summary} className="picker-select">
        <Sprite item={item} decorative />
        <span>
          {label} · {item?.name ?? 'Choose an item'}
        </span>
      </summary>
      {expanded && (
        <div className="item-picker-panel">
          <label>
            {label} search
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search item names" />
          </label>
          <div className="item-picker-results">
            {matches.slice(0, 60).map((choice) => (
              <button
                type="button"
                className="item"
                key={choice.id}
                aria-current={choice.id === value || undefined}
                onClick={() => {
                  if (disclosure.current) disclosure.current.open = false;
                  setQuery('');
                  onChange(choice.id);
                  summary.current?.focus();
                }}
              >
                <Sprite item={choice} decorative />
                {choice.name}
              </button>
            ))}
          </div>
          {matches.length === 0 && <small>No items match.</small>}
          {matches.length > 60 && <small>Showing 60 of {matches.length} matches.</small>}
        </div>
      )}
    </details>
  );
}
export function Metric({
  label,
  value,
  detail,
}: {
  label: string;
  value: React.ReactNode;
  detail?: React.ReactNode;
}) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong>{value}</strong>
      {detail && <small>{detail}</small>}
    </div>
  );
}
export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="empty">
      <p>{children}</p>
    </div>
  );
}
