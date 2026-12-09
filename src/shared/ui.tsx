'use client';
import { useMemo, useState } from 'react';
import type { Item } from '@/domain/model';
import { siteAsset } from '@/shared/site-path';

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
  item?: Pick<Item, 'itemIcon' | 'name'>;
  decorative?: boolean;
}) {
  const path = item?.itemIcon?.path;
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
      ◇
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
  const item = items.find((i) => i.id === value);
  const matches = useMemo(
    () =>
      items
        .filter((i) => i.name.toLowerCase().includes(query.trim().toLowerCase()))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [items, query],
  );
  const choices = matches.slice(0, 60);
  if (item && !choices.some((i) => i.id === value)) choices.unshift(item);
  return (
    <div className="picker">
      <label>
        {label} search
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search item names" />
      </label>
      <label>
        {label}
        <span className="picker-select">
          <Sprite item={item} />
          <select value={value} onChange={(e) => onChange(e.target.value)}>
            {choices.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </select>
        </span>
      </label>
      {(matches.length > 60 || matches.length === 0) && (
        <small>
          {matches.length === 0
            ? 'No items match.'
            : `Showing up to 60 of ${matches.length} matches. Type to narrow the results.`}
        </small>
      )}
    </div>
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
      <span aria-hidden="true">◇</span>
      <p>{children}</p>
    </div>
  );
}
