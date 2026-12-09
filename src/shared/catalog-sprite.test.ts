import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { starterCatalog } from '@/data/catalog';
import manifest from '@/data/catalog-icons.json';
import { catalogSprite } from './catalog-sprite';
import { ItemName, ItemPicker } from './ui';

it('serves a verified 32 px parent-item sprite for every bundled catalog entry', () => {
  expect(Object.keys(manifest)).toHaveLength(starterCatalog.length);
  expect(starterCatalog.length).toBe(1240);
  const verified = new Set<string>();
  for (const item of starterCatalog) {
    const icon = catalogSprite(item);
    expect(icon, item.name).toBeDefined();
    expect(icon?.source, item.name).toMatch(/^https:\/\/growtopiawiki\.com\/w\//);
    const path = icon!.path;
    if (verified.has(path)) continue;
    const file = readFileSync('public' + path);
    expect(file.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(file.readUInt32BE(16)).toBe(32);
    expect(file.readUInt32BE(20)).toBe(32);
    verified.add(path);
  }
  expect(verified.size).toBe(1219);
});

it('uses the item sprite in rows and pickers without using the seed sprite', () => {
  const base = starterCatalog.find((item) => item.name === 'Bathtub')!;
  const item = { ...base, seedIcon: { path: '/sprites/bathtub-seed.png', source: 'https://example.com' } };
  const row = renderToStaticMarkup(createElement(ItemName, { item }));
  const picker = renderToStaticMarkup(
    createElement(ItemPicker, { items: [item], value: item.id, onChange: () => {} }),
  );
  for (const html of [row, picker]) {
    expect(html).toContain('/catalog-sprites/230.png');
    expect(html).not.toContain('bathtub-seed.png');
  }
});

it('uses the exact source-list sprite for RSP entries with grouped names', () => {
  expect(catalogSprite({ name: 'Paint Bucket' })?.path).toBe('/catalog-sprites/3478.png');
  expect(catalogSprite({ name: 'Command - Move' })?.path).toBe('/catalog-sprites/5672.png');
  expect(catalogSprite({ name: 'Tangram Block A' })?.path).toBe('/catalog-sprites/626.png');
  expect(catalogSprite({ name: 'Bathtub', parentId: 231 })).toBeUndefined();
});
